// The voice-over reads one sentence at a time (short utterances, dependable pause and resume).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pauseSpeech, resumeSpeech, sentences, speak, stopSpeech } from '../src/components/speech'

const mocks = vi.hoisted(() => ({
  state: { settings: { voice: { enabled: true, rate: 1 } }, capabilities: { voice: false } },
  assist: vi.fn(),
  note: vi.fn(),
  audio: vi.fn(),
}))
vi.mock('../src/state/store', () => ({
  getState: () => mocks.state,
  noteAssist: mocks.assist,
  noteVoice: mocks.note,
  svc: () => ({ features: {} }),
}))
vi.mock('../src/services/features', () => ({
  featureMessage: () => 'The server voice is unavailable right now.',
  narrationAudio: mocks.audio,
}))

describe('voice-over sentences', () => {
  it('splits after . ! ? followed by a space, and keeps numbers, code and quotes whole', () => {
    expect(sentences('This line stores “3.5” in x. Why? p->next is read! Done.')).toEqual(['This line stores “3.5” in x.', 'Why?', 'p->next is read!', 'Done.'])
    expect(sentences('  One sentence without a full stop  ')).toEqual(['One sentence without a full stop'])
    expect(sentences('')).toEqual([])
  })
})

describe('narration provider transitions', () => {
  class Utterance {
    rate = 1
    onend?: () => void
    onerror?: () => void
    onboundary?: (event: { charIndex: number }) => void
    constructor(public text: string) {}
  }
  const spoken: Utterance[] = []
  const engine = {
    paused: false,
    speaking: false,
    speak: vi.fn((u: Utterance) => { spoken.push(u) }),
    cancel: vi.fn(),
    pause: vi.fn(), // browser that cannot hold speech
    resume: vi.fn(),
  }
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    spoken.length = 0
    engine.speak.mockImplementation((u: Utterance) => { spoken.push(u) })
    mocks.state.capabilities.voice = false
    vi.stubGlobal('window', { speechSynthesis: engine })
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  })
  afterEach(() => {
    stopSpeech()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('does not speak if the server fails while paused; resumes only on Play', async () => {
    mocks.state.capabilities.voice = true
    let reject!: (reason: Error) => void
    mocks.audio.mockReturnValueOnce(new Promise((_resolve, r) => { reject = r }))
    const done = vi.fn()
    const error = vi.fn()
    speak('Read this.', '1.1-E2', done, error)
    pauseSpeech()
    reject(new Error('offline'))
    await Promise.resolve()
    await Promise.resolve()
    expect(mocks.note).toHaveBeenCalled()
    expect(spoken).toHaveLength(0)
    expect(done).not.toHaveBeenCalled()
    expect(resumeSpeech()).toBe(true)
    expect(spoken).toHaveLength(1)
    spoken[0].onend?.()
    expect(done).toHaveBeenCalledTimes(1)
    expect(error).not.toHaveBeenCalled()
    expect(mocks.assist).toHaveBeenCalledTimes(1)
  })

  it('ignores canceled browser utterance callbacks after a replacement resumes', () => {
    const done = vi.fn()
    const error = vi.fn()
    speak('First. Second.', undefined, done, error)
    pauseSpeech()
    vi.advanceTimersByTime(250)
    expect(resumeSpeech()).toBe(true)
    expect(spoken).toHaveLength(2)
    spoken[0].onend?.()
    spoken[0].onerror?.()
    expect(spoken).toHaveLength(2)
    expect(done).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
    spoken[1].onend?.()
    expect(spoken[2].text).toBe('Second.')
    spoken[2].onend?.()
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('reports a later sentence exception rather than skipping or hanging', () => {
    const done = vi.fn()
    const error = vi.fn()
    speak('First. Second.', undefined, done, error)
    engine.speak.mockImplementationOnce(() => { throw new Error('speech unavailable') })
    spoken[0].onend?.()
    expect(error).toHaveBeenCalledTimes(1)
    expect(done).not.toHaveBeenCalled()
  })
})
