// Thresholds are fixed: a value a student saved earlier (or sends now) never loosens a lock.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApiServices } from '../src/services/api'
import { DEFAULT_SETTINGS } from '../src/services/api/types'
import { THRESHOLDS, type SettingsDTO } from '../src/services/api/types'
import { correctSubmission, newStudent, submit } from './helpers'

describe('fixed thresholds', () => {
  it('a stored "1 pass is enough" setting does not unlock 1.2 after one Medium pass on 1.1', async () => {
    const st = await newStudent()
    const loose = { ...(await st.s.progress.settings()), thresholds: { ...THRESHOLDS, indepForApplying: 1 } } as SettingsDTO
    await st.s.progress.saveSettings(loose)
    await submit(st, '1.1-M1')
    // the grading side refuses with the fixed values (contract E1 403), whatever the stored settings say
    await expect(st.s.evaluation.evaluate({ activityId: '1.2-E1', submission: correctSubmission('1.2-E1'), context: 'practice' }))
      .rejects.toMatchObject({ status: 403, details: { reason: 'ACTIVITY_LOCKED' } })
    expect((await st.model()).objectives['1.1'].status).not.toBe('applying')
  })
})

describe('API mode: P7 never carries a student-chosen threshold', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('sends the fixed values (older servers require the field), whatever the settings object holds', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(DEFAULT_SETTINGS), { status: 200, headers: { 'Content-Type': 'application/json' } })))
    const api = createApiServices('https://api.example', { get: () => 'jwt', set: () => {} })
    await api.progress.saveSettings({ ...DEFAULT_SETTINGS, theme: 'dark', thresholds: { ...THRESHOLDS, indepForApplying: 1 } } as SettingsDTO)
    const body = JSON.parse(String((vi.mocked(fetch).mock.calls[0] as [string, RequestInit])[1].body))
    expect(body.theme).toBe('dark')
    expect(body.thresholds).toEqual(THRESHOLDS)
  })
})
