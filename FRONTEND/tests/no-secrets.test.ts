import { describe, expect, it } from 'vitest'
import { readdirSync } from 'node:fs'
import { badEnvNames, keyPatternsIn, read, secretEnvReads, sourceFiles } from '../scripts/no-secrets'

describe('no secrets in the frontend', () => {
  it('no source file reads an env variable named like a key, secret or token', () => {
    const hits = sourceFiles('src').flatMap((f) => secretEnvReads(read(f)).map((n) => `${f}: ${n}`))
    expect(hits).toEqual([])
  })
  it('.env files define only VITE_API_BASE_URL (names checked, values never read out)', () => {
    const files = readdirSync('.').filter((f) => f.startsWith('.env'))
    expect(files).toContain('.env.example')
    for (const f of files) expect(badEnvNames(read(f)), f).toEqual([])
  })
  it('the rules catch what they should and allow the app', () => {
    expect(secretEnvReads('import.meta.env.VITE_AI_KEY; import.meta.env.VITE_TTS_TOKEN; import.meta.env.VITE_API_BASE_URL')).toEqual(['VITE_AI_KEY', 'VITE_TTS_TOKEN'])
    expect(badEnvNames('# c\nVITE_API_BASE_URL=x\nexport GEMINI_API_KEY=y\n')).toEqual(['GEMINI_API_KEY'])
    expect(keyPatternsIn('a="sk-' + 'a'.repeat(30) + '"')).toHaveLength(1)
    expect(keyPatternsIn('k="AIza' + 'B'.repeat(35) + '"')).toHaveLength(1)
    expect(keyPatternsIn('h="Bearer ' + 'x'.repeat(30) + '"')).toHaveLength(1)
    expect(keyPatternsIn('h.Authorization=`Bearer ${t}`; const task-list = 1')).toEqual([])
  })
})
