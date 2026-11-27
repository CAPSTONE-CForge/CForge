// How much assistance an attempt used, computed from the event log. Implemented identically by the
// server in API mode (see API_CONTRACT.md → "Assistance").
import type { AssistancePayload, ProgressEventDTO } from './api/types'

export function computeAssistance(events: ProgressEventDTO[], activityId: string, activityKind: string): AssistancePayload {
  let lastAttempt = -1
  events.forEach((e, i) => { if (e.type === 'attempt' && e.payload.activityId === activityId) lastAttempt = i })
  let hintMax: AssistancePayload['hintMax'] = 0
  let visualizerBeforePass = false
  let revealed = false
  let failedTraces = 0
  events.forEach((e, i) => {
    if (e.type === 'assist' && e.payload.activityId === activityId) {
      if (e.payload.kind === 'reveal') revealed = true
      if (i > lastAttempt) {
        if (e.payload.kind === 'hint' && e.payload.level) hintMax = Math.max(hintMax, e.payload.level) as AssistancePayload['hintMax']
        if (e.payload.kind === 'visualizer') visualizerBeforePass = true
      }
    }
    if (e.type === 'attempt' && e.payload.activityId === activityId && (activityKind === 'trace' || activityKind === 'memory') && !e.payload.passed) failedTraces++
  })
  // Note: the system Level 1 hint given after a "slip" quick check is applied by the adaptive engine.
  // predict-first kinds (trace, memory): two wrong predictions unlock the visualizer, so the answer counts as revealed
  if ((activityKind === 'trace' || activityKind === 'memory') && failedTraces >= 2) revealed = true
  return { hintMax, visualizerBeforePass, revealed }
}
