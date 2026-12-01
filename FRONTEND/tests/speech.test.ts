// The voice-over reads one sentence at a time (short utterances, dependable pause and resume).
import { describe, expect, it } from 'vitest'
import { sentences } from '../src/components/speech'

describe('voice-over sentences', () => {
  it('splits after . ! ? followed by a space, and keeps numbers, code and quotes whole', () => {
    expect(sentences('This line stores “3.5” in x. Why? p->next is read! Done.')).toEqual(['This line stores “3.5” in x.', 'Why?', 'p->next is read!', 'Done.'])
    expect(sentences('  One sentence without a full stop  ')).toEqual(['One sentence without a full stop'])
    expect(sentences('')).toEqual([])
  })
})
