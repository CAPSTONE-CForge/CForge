// Voice-over: the server's voice when /capabilities says voice is on, else the browser's text-to-speech, read one
// sentence at a time. A failed server voice falls back to the browser's, with a short "Voice unavailable" note.
// Sentences keep each utterance short (Chrome's online voices stop a long utterance after about 15 seconds without
// reporting its end) and make pause and resume dependable: resume continues the paused sentence, or — where the browser
// cannot pause speech — says it again from the last word it reached.
import { getState, noteAssist, noteVoice, svc } from '../state/store'
import { featureMessage, narrationAudio } from '../services/features'

type Session = {
  id: number
  sentences: string[]
  /** The sentence being read, and where in it to continue (the last word the browser reported). */
  i: number
  from: number
  state: 'speaking' | 'paused' | 'done'
  /** The browser paused the utterance itself (so resume() continues it); false when it had to be cancelled. */
  held: boolean
  rate: number
  onDone?: () => void
  onError?: () => void
}

let session: Session | null = null
let seq = 0

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : undefined)

/** Sentences: split after . ! ? followed by a space (so "3.5" and "a->b" stay whole). */
export function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean)
}

/** Silence everything and clear a pause left by an earlier session (Chrome keeps new speech queued while paused). */
function hush(s: SpeechSynthesis) {
  s.cancel()
  if (s.paused) s.resume()
}

function sayCurrent(se: Session) {
  const s = synth()
  if (!s || se !== session) return
  const text = se.sentences[se.i].slice(se.from)
  const base = se.from
  const u = new SpeechSynthesisUtterance(text)
  u.rate = se.rate
  // remember the last word reached, to continue from there if the browser cannot pause
  u.onboundary = (e) => { if (se === session && se.state === 'speaking') se.from = base + e.charIndex }
  const next = () => {
    if (se !== session || se.state !== 'speaking') return // stopped, replaced, or cancelled for a pause
    se.i++
    se.from = 0
    if (se.i < se.sentences.length) sayCurrent(se)
    else { se.state = 'done'; session = null; se.onDone?.() }
  }
  u.onend = next
  // a failed sentence ends the voice-over here: playback must not skip ahead past an explanation nobody heard
  // (our own pause and stop change the state first, so their cancellations never arrive here)
  u.onerror = () => {
    if (se !== session || se.state !== 'speaking') return
    se.state = 'done'
    session = null
    se.onError?.()
  }
  s.speak(u)
}

/** Reads text aloud when voice-over is on. With `activityId`, the narration is recorded: it makes the try guided.
 *  `onDone` runs once when the whole text has been read (or at once if nothing can be read); `onError` instead, when
 *  the speech engine reports a failure part-way (the rest is not read). */
export function speak(text: string, activityId?: string, onDone?: () => void, onError?: () => void) {
  const st = getState()
  const v = st.settings.voice
  stopSpeech()
  if (!v.enabled || !sentences(text).length) { onDone?.(); return }
  if (st.capabilities.voice) serverSpeak(text, v.rate, activityId, onDone, onError)
  else browserSpeak(text, activityId, onDone, onError)
}

// ---- the server's voice: one audio element per narration, fetched once per text and speed (services/features.ts)
type Player = {
  audio?: HTMLAudioElement
  url?: string
  paused: boolean
  fail?: (error: unknown) => void
}
let player: Player | null = null
/** Returns the current progress of the active narration. */
export function speechProgress(): string {
  if (player) {
    return player.audio
      ? `audio:${player.audio.currentTime}`
      : 'audio:loading'
  }

  if (session) {
    return `browser:${session.id}:${session.i}:${session.from}`
  }

  return 'idle'
}
function release(p: Player) { p.audio?.pause(); if (p.url) URL.revokeObjectURL(p.url) }

function serverSpeak(text: string, rate: number, activityId?: string, onDone?: () => void, onError?: () => void) {
  const me: Player = { paused: false }
  player = me
  const fallback = (e: unknown) => {
    if (player !== me) return
    player = null
    release(me)
    noteVoice(`Voice unavailable: ${featureMessage(e, 'The server voice')}${synth() ? ' Using the browser voice instead.' : ''}`)
    browserSpeak(text, activityId, onDone, onError)
  }

  me.fail = fallback

  narrationAudio(svc().features, text, rate).then((src) => {
    if (player !== me) return
    const url = typeof src === 'string' ? src : URL.createObjectURL(src)
    me.url = typeof src === 'string' ? undefined : url
    const a = new Audio(url)
    a.playbackRate = rate
    me.audio = a
    a.onended = () => { if (player !== me) return; player = null; release(me); onDone?.() }
    a.onerror = () => fallback(new Error('audio'))
    noteVoice(undefined)
    if (activityId) noteAssist(activityId, 'narration')
    if (!me.paused) a.play().catch(fallback)
  }, fallback)
}

function browserSpeak(text: string, activityId?: string, onDone?: () => void, onError?: () => void) {
  const v = getState().settings.voice
  const s = synth()
  const parts = sentences(text)
  // Empty narration does not require speech.
  if (!parts.length) {
    onDone?.()
    return
  }

  // An unavailable speech engine is a failure.
  if (!s) {
    onError?.()
    return
  }
  try {
    hush(s)
    session = { id: ++seq, sentences: parts, i: 0, from: 0, state: 'speaking', held: false, rate: v.rate, onDone, onError }
    sayCurrent(session)
    if (activityId) noteAssist(activityId, 'narration')
  } catch {
    session = null
    onError?.()
  }
}

/** Stops the voice-over; nothing of it continues or reports an end. */
export function stopSpeech() {
  if (player) { release(player); player = null }
  session = null
  const s = synth()
  try { if (s) hush(s) } catch { /* ignore */ }
}

/** Pauses the voice-over where it is. */
export function pauseSpeech() {
  if (player) { player.paused = true; player.audio?.pause(); return }
  const se = session, s = synth()
  if (!se || !s || se.state !== 'speaking') return
  se.state = 'paused'
  se.held = true
  s.pause()
  // some voices ignore pause(): then silence it, and resume will say the sentence again from the last word reached
  setTimeout(() => {
    if (se === session && se.state === 'paused' && se.held && !s.paused) { se.held = false; hush(s) }
  }, 250)
}

/** Continues a paused voice-over from where it stopped. False if there is nothing to continue. */
export function resumeSpeech(): boolean {
  if (player) {
  const current = player
  current.paused = false

  current.audio?.play().catch((error) => {
    if (player === current) {
      current.fail?.(error)
    }
  })

  return true
}
  const se = session, s = synth()
  if (!se || !s || se.state !== 'paused') return false
  se.state = 'speaking'
  if (se.held && s.paused) {
    const at = se.i
    s.resume()
    // if the browser dropped the paused sentence, say it again from the last word reached
    setTimeout(() => { if (se === session && se.state === 'speaking' && se.i === at && !s.speaking) sayCurrent(se) }, 400)
  } else {
    hush(s)
    sayCurrent(se)
  }
  se.held = false
  return true
}
