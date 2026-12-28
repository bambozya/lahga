import { describe, expect, it } from 'vitest'
import * as v from 'valibot'
import { CONTRIBUTOR_SOURCE, KNOWN_SOURCES, NO_SOURCE, SeedSource, modelSource, seedSource, sourceDifferences } from '../../shared/utils/sources'

describe('seedSource: the importer refuses a file that does not say where it came from', () => {
  const words = [{ headword: 'سيارة', entries: [{ dialect: 'egyptian', form: 'عربية' }] }]

  it('refuses a file with no source key', () => {
    const r = seedSource({ words })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toBe(NO_SOURCE)
  })

  it('refuses a bare list of words, which has nowhere to put one', () => {
    expect(seedSource(words).ok).toBe(false)
  })

  it('refuses an empty or null source', () => {
    expect(seedSource({ source: null, words }).ok).toBe(false)
    expect(seedSource({ source: '', words }).ok).toBe(false)
  })

  it('accepts the slug of a source the site has', () => {
    expect(seedSource({ source: 'maknuune', words })).toEqual({ ok: true, source: 'maknuune' })
  })

  it('accepts a full definition', () => {
    const r = seedSource({ source: KNOWN_SOURCES.wiktionary, words })
    expect(r.ok).toBe(true)
  })

  it('names the field that is wrong in a definition', () => {
    const r = seedSource({ source: { slug: 'claude-2026-09', kind: 'model', name: 'Claude، أيلول ٢٠٢٦' }, words })
    expect(r).toEqual({ ok: false, message: expect.stringContaining('model') })
  })

  it('SeedSource itself, which the importer endpoint parses, has no empty value', () => {
    expect(v.safeParse(SeedSource, undefined).success).toBe(false)
    expect(v.safeParse(SeedSource, 'maknuune').success).toBe(true)
  })
})

describe('SeedSource definitions', () => {
  const ok = (s: unknown) => v.safeParse(SeedSource, s).success

  it('keeps contributor and unknown out of seed files', () => {
    expect(ok(CONTRIBUTOR_SOURCE)).toBe(false)
    expect(ok({ slug: 'mystery', kind: 'unknown', name: 'مجهول' })).toBe(false)
  })

  it('wants a licence from a dictionary or a wiki, and a model name from a model', () => {
    expect(ok({ slug: 'some-lexicon', kind: 'dictionary', name: 'معجم ما' })).toBe(false)
    expect(ok({ slug: 'some-lexicon', kind: 'dictionary', name: 'معجم ما', licence: 'CC BY 4.0' })).toBe(true)
    expect(ok({ slug: 'gpt-2026-12', kind: 'model', name: 'ChatGPT' })).toBe(false)
  })

  it('checks slugs, links and dates', () => {
    expect(ok('Maknuune')).toBe(false)
    expect(ok('a')).toBe(false)
    expect(ok({ ...KNOWN_SOURCES.maknuune, url: 'ftp://example.org' })).toBe(false)
    expect(ok({ ...KNOWN_SOURCES.maknuune, url: '' })).toBe(false)
    expect(ok({ ...modelSource('Claude', '2026-09-24'), draftedOn: '2026-13' })).toBe(false)
    expect(ok({ ...modelSource('Claude', '2026-09-24'), draftedOn: '2026-09-24' })).toBe(true)
  })

  it('every known source passes its own rules', () => {
    for (const s of Object.values(KNOWN_SOURCES)) expect(ok(s)).toBe(true)
  })
})

describe('modelSource', () => {
  it('is one row per model and month', () => {
    expect(modelSource('Claude', '2026-09-24')).toEqual({ slug: 'claude-2026-09', kind: 'model', name: 'ذكاء اصطناعي، أيلول ٢٠٢٦', model: 'Claude', draftedOn: '2026-09' })
    expect(modelSource('ChatGPT', new Date('2026-12-26T10:00:00Z')).slug).toBe('chatgpt-2026-12')
    expect(modelSource('GPT 5.5', '2027-01-02').slug).toBe('gpt-5-5-2027-01')
  })

  it('refuses a model name it cannot make a slug of', () => {
    expect(() => modelSource('نموذج', '2026-09')).toThrow()
  })
})

describe('sourceDifferences', () => {
  it('lists the fields a definition disagrees on with the stored row, null and missing alike', () => {
    const stored = { ...KNOWN_SOURCES.maknuune, model: null, draftedOn: null }
    expect(sourceDifferences(KNOWN_SOURCES.maknuune, stored)).toEqual([])
    expect(sourceDifferences({ ...KNOWN_SOURCES.maknuune, licence: 'CC BY 4.0' }, stored)).toEqual(['licence'])
  })
})
