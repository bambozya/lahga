import { describe, expect, it } from 'vitest'
import { CHATGPT_DRAFTS, CLAUDE_DRAFTS, fileOrder, planBackfill, sourceForFile, type LiveLink, type SeedFile } from '../../scripts/lib/backfill-sources'
import { KNOWN_SOURCES } from '../../shared/utils/sources'
import { attestKey, maknuuneKeys, peaceCorpsKeys, wiktionaryKeys } from '../../scripts/lib/lexicon-attestations'
import { normalizeArabic } from '../../shared/utils/arabic'

const SYSTEM = 2

let next = 1
function link(headword: string, dialect: string, form: string, extra: Partial<LiveLink> = {}): LiveLink {
  return {
    id: next++, headword, headwordKey: normalizeArabic(headword), dialect, form, formKey: normalizeArabic(form),
    spellingKeys: [], createdBy: SYSTEM, source: null, live: true, ...extra,
  }
}
const file = (name: string, words: SeedFile['words'], source?: SeedFile['source']): SeedFile => ({ name, words, source })
const slugs = (plan: ReturnType<typeof planBackfill>) => Object.fromEntries([...plan.assign].map(([s, a]) => [s, a.ids]))

describe('sourceForFile (#56)', () => {
  it('takes the source a file names, as its slug', () => {
    expect(sourceForFile({ name: 'words-103-claude-children.json', source: { slug: 'claude-2026-12', kind: 'model', name: 'x', model: 'Claude' } })).toBe('claude-2026-12')
    expect(sourceForFile({ name: 'words-200.json', source: 'maknuune' })).toBe('maknuune')
  })

  it('goes by name for the files older than #55', () => {
    expect(sourceForFile({ name: 'words-38-maknuune-palestinian.json' })).toEqual(KNOWN_SOURCES.maknuune)
    expect(sourceForFile({ name: 'words-59-maknuune-round2.json' })).toEqual(KNOWN_SOURCES.maknuune)
    expect(sourceForFile({ name: 'words-39-peace-corps-jordan.json' })).toEqual(KNOWN_SOURCES.peaceCorpsJordan)
    expect(sourceForFile({ name: 'words-58-wiktionary.json' })).toEqual(KNOWN_SOURCES.wiktionary)
    expect(sourceForFile({ name: 'words-97-chatgpt-school.json' })).toEqual(CHATGPT_DRAFTS)
  })

  it('counts every other file as drafted by AI', () => {
    for (const name of ['words-02-social.json', 'words-54-wortatlas-verbs.json', 'words-99-llm-trial.json', 'words-draft.json']) {
      expect(sourceForFile({ name })).toEqual(CLAUDE_DRAFTS)
    }
  })

  it('shows every model with the same plain label', () => {
    expect(CLAUDE_DRAFTS.name).toBe(CHATGPT_DRAFTS.name)
    expect(CLAUDE_DRAFTS.name).not.toMatch(/Claude/)
  })
})

describe('fileOrder', () => {
  it('sorts by number, a file without one last', () => {
    expect(['words-100-a.json', 'words-draft.json', 'words-10-b.json', 'words-02-c.json'].sort(fileOrder))
      .toEqual(['words-02-c.json', 'words-10-b.json', 'words-100-a.json', 'words-draft.json'])
  })
})

describe('planBackfill', () => {
  const maknuune = file('words-38-maknuune-palestinian.json', [{ headword: 'بطانية', entries: [{ dialect: 'palestinian', form: 'حرام' }] }])
  const llm = file('words-60-llm-dialects-1.json', [
    { headword: 'بطانية', entries: [{ dialect: 'palestinian', form: 'حرام' }, { dialect: 'gulf', form: 'بطانية' }] },
    { headword: 'كوخ', entries: [{ dialect: 'egyptian', form: 'عشة', spellings: ['عشّه'] }] },
  ])

  it('gives a matched line its file, and the earlier file wins a disagreement', () => {
    const a = link('بطانية', 'palestinian', 'حرام')
    const b = link('بطانية', 'gulf', 'بطانية')
    const plan = planBackfill([a, b], [llm, maknuune], SYSTEM)
    expect(slugs(plan)).toEqual({ maknuune: [a.id], claude: [b.id] })
    expect(plan.conflicts).toHaveLength(1)
    expect(plan.conflicts[0]).toContain('words-38')
  })

  it('lets a lexicon vouch only for its own dialects', () => {
    // The Maknuune file carries the word's Iraqi line along; an earlier AI file made it.
    const carriedFile = file('words-38-maknuune-palestinian.json', [{ headword: 'الآن', entries: [{ dialect: 'palestinian', form: 'هسا' }, { dialect: 'iraqi', form: 'هسة' }] }])
    const topic = file('words-41-llm-mix.json', [{ headword: 'الآن', entries: [{ dialect: 'iraqi', form: 'هسة' }] }])
    const pal = link('الآن', 'palestinian', 'هسا')
    const iraqi = link('الآن', 'iraqi', 'هسة')
    const plan = planBackfill([pal, iraqi], [carriedFile, topic], SYSTEM)
    expect(slugs(plan)).toEqual({ maknuune: [pal.id], claude: [iraqi.id] })
    expect(plan.conflicts).toEqual([])

    // Found in no other file: drafted by AI, not cited to the lexicon.
    const alone = planBackfill([link('الآن', 'iraqi', 'هسة')], [carriedFile], SYSTEM)
    expect([...alone.assign.keys()]).toEqual(['claude'])
  })

  it('reads Wiktionary as its seven dialects', () => {
    const wikt = file('words-58-wiktionary.json', [{ headword: 'سمك', entries: [{ dialect: 'gulf', form: 'سمچ' }, { dialect: 'iraqi', form: 'سمچ' }] }])
    const gulf = link('سمك', 'gulf', 'سمچ')
    const iraqi = link('سمك', 'iraqi', 'سمچ')
    expect(slugs(planBackfill([gulf, iraqi], [wikt], SYSTEM))).toEqual({ wiktionary: [gulf.id], claude: [iraqi.id] })
  })

  it('does not list two files that agree', () => {
    const again = file('words-61-llm-dialects-2.json', llm.words)
    const plan = planBackfill([link('بطانية', 'gulf', 'بطانية')], [llm, again], SYSTEM)
    expect(plan.conflicts).toEqual([])
  })

  it('matches through normalisation and through a spelling, on either side', () => {
    const a = link('كوخ', 'egyptian', 'عشّة')
    const b = link('كوخ', 'egyptian', 'عشا', { spellingKeys: [normalizeArabic('عشه')] })
    const plan = planBackfill([a, b], [llm], SYSTEM)
    expect(slugs(plan)).toEqual({ claude: [a.id, b.id] })
  })

  it('keeps a source a link already has', () => {
    const plan = planBackfill([link('بطانية', 'gulf', 'بطانية', { source: 'claude-2026-12' })], [llm], SYSTEM)
    expect(plan.alreadySourced).toBe(1)
    expect(plan.assign.size).toBe(0)
  })

  it('falls back to dialect and form when the headword changed, only if one source has it', () => {
    const renamed = link('غطاء', 'gulf', 'بطانية')
    const plan = planBackfill([renamed], [llm], SYSTEM)
    expect(slugs(plan)).toEqual({ claude: [renamed.id] })
    expect(plan.formOnly).toHaveLength(1)

    const torn = link('غطاء', 'palestinian', 'حرام')
    const plan2 = planBackfill([torn], [llm, maknuune], SYSTEM)
    expect(slugs(plan2)).toEqual({ unknown: [torn.id] })
    expect(plan2.unknown[0]).toContain('several sources')
  })

  it('files a person\'s unmatched line under contributors, the importer\'s under AI, anything else under unknown', () => {
    const mine = link('شاي', 'egyptian', 'شاي', { createdBy: 1 })
    const orphan = link('قهوة', 'egyptian', 'قهوة')
    const nobody = link('ماء', 'egyptian', 'مية', { createdBy: null, live: false })
    const plan = planBackfill([mine, orphan, nobody], [llm], SYSTEM)
    expect(slugs(plan)).toEqual({ contributors: [mine.id], claude: [orphan.id], unknown: [nobody.id] })
    expect(plan.orphans).toHaveLength(1)
    expect(plan.unknown[0]).toContain('no account')
    expect(plan.unknown[0]).toContain('مخفي')
  })
})

describe('lexicon attestations', () => {
  it('reads Maknuune rows, one key per MSA gloss, without the harakat', () => {
    const keys = maknuuneKeys([
      { FORM: 'هَسّا', GLOSS_MSA: 'الآن#حالاً' },
      { LEMMA: 'بُكْرَة', GLOSS_MSA: 'غداً' },
      { FORM: 'إشي', GLOSS_MSA: '' },
    ])
    expect(keys).toEqual(new Set([attestKey('الآن', 'palestinian', 'هسا'), attestKey('حالاً', 'palestinian', 'هسا'), attestKey('غداً', 'palestinian', 'بكرة')]))
  })

  it('reads the Wiktionary cluster list', () => {
    const keys = wiktionaryKeys('# header\n\nfish|noun\tسمك\ttrusted\tegyptian:سمك  gulf:سمچ/سمك\n')
    expect(keys).toEqual(new Set([attestKey('سمك', 'egyptian', 'سمك'), attestKey('سمك', 'gulf', 'سمچ'), attestKey('سمك', 'gulf', 'سمك')]))
  })

  it('reads the Peace Corps pairs from the converter\'s text', () => {
    const keys = peaceCorpsKeys("const X = 1\nconst PAIRS: [string, string][] = [\n  ['الآن', 'هسا'],\n  ['جيد', 'كويس'],\n]\nmain()\n")
    expect(keys).toEqual(new Set([attestKey('الآن', 'jordanian', 'هسا'), attestKey('جيد', 'jordanian', 'كويس')]))
  })
})

describe('planBackfill with the lexicons\' own data', () => {
  const starter = file('words-00-starter (server/db/seed-data.ts)', [{ headword: 'الآن', entries: [{ dialect: 'palestinian', form: 'هسا' }, { dialect: 'egyptian', form: 'دلوقتي' }, { dialect: 'gulf', form: 'الحين' }] }])
  const maknuune = file('words-38-maknuune-palestinian.json', [{ headword: 'الآن', entries: [{ dialect: 'palestinian', form: 'هسا' }, { dialect: 'palestinian', form: 'هلأ' }] }])
  const wikt = file('words-58-wiktionary.json', [{ headword: 'الآن', entries: [{ dialect: 'egyptian', form: 'دلوقتي' }, { dialect: 'gulf', form: 'الحين' }] }])
  const attested = new Map([
    ['maknuune', new Set([attestKey('الآن', 'palestinian', 'هسا')])],
    ['wiktionary', new Set([attestKey('الآن', 'egyptian', 'دلوقتي')])],
  ])

  it('credits the dictionary that lists a line, though AI drafted it first', () => {
    const pal = link('الآن', 'palestinian', 'هسا')
    const eg = link('الآن', 'egyptian', 'دلوقتي')
    const plan = planBackfill([pal, eg], [starter, maknuune, wikt], SYSTEM, attested)
    expect(slugs(plan)).toEqual({ maknuune: [pal.id], wiktionary: [eg.id] })
    expect(plan.cited).toHaveLength(2)
    expect(plan.cited[0]).toContain('words-00')
  })

  it('does not credit a lexicon file\'s line that the lexicon does not list', () => {
    // Gulf الحين is in the Wiktionary file (carried along) but not in Wiktionary's list.
    const gulf = link('الآن', 'gulf', 'الحين')
    // Palestinian هلأ is in the Maknuune file only, and Maknuune does not list it.
    const hala = link('الآن', 'palestinian', 'هلأ')
    const plan = planBackfill([gulf, hala], [starter, maknuune, wikt], SYSTEM, attested)
    expect(slugs(plan)).toEqual({ claude: [gulf.id, hala.id] })
    expect(plan.cited).toEqual([])
  })

  it('credits the lexicon whose file brought the line in when two list it', () => {
    const both = new Map([
      ['maknuune', new Set([attestKey('الآن', 'palestinian', 'هسا')])],
      ['wiktionary', new Set([attestKey('الآن', 'palestinian', 'هسا')])],
    ])
    const wiktFirst = file('words-58-wiktionary.json', [{ headword: 'الآن', entries: [{ dialect: 'palestinian', form: 'هسا' }] }])
    const later = file('words-59-maknuune-round2.json', [{ headword: 'الآن', entries: [{ dialect: 'palestinian', form: 'هسا' }] }])
    const pal = link('الآن', 'palestinian', 'هسا')
    expect(slugs(planBackfill([pal], [wiktFirst, later], SYSTEM, both))).toEqual({ wiktionary: [pal.id] })
    // Neither file has it: the lexicon imported first.
    expect(slugs(planBackfill([pal], [starter], SYSTEM, both))).toEqual({ maknuune: [pal.id] })
  })

  it('credits a lexicon for a line only an AI file has, when the lexicon lists it', () => {
    const pal = link('الآن', 'palestinian', 'هسا')
    expect(slugs(planBackfill([pal], [starter], SYSTEM, attested))).toEqual({ maknuune: [pal.id] })
  })
})
