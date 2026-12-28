/**
 * The matching behind `npm run backfill-sources` (#56): which source each link
 * already on the site gets, worked out from the seed files that made it. Pure,
 * so the rules can be tested; scripts/backfill-sources.ts does the fetching.
 *
 * The rules, in order:
 *   1. A link that has a source keeps it.
 *   2. A line an open lexicon lists in its own raw data (lexicon-attestations.ts)
 *      is credited to that lexicon, even when an AI file drafted it first
 *      (decided 2026-12-28 on #56). Listed when an earlier file made it.
 *   3. A link whose headword, dialect and form (or one of its spellings) are in
 *      a seed file gets that file's source. Two files with the same line: the
 *      earlier file wins (by number), and the link is listed when the two
 *      disagree about the source. A lexicon's file vouches only for the lines
 *      the lexicon lists (rule 2), or, without its raw data, for the dialects
 *      it has (LEXICON_DIALECTS): its converter carried the word's other
 *      lines along, so those come from an earlier file, and a line found
 *      nowhere else was drafted by AI.
 *   4. No such line, but the dialect and form appear in the files under other
 *      headwords, all from one source: that source (the word was renamed or
 *      merged since). Listed, so it can be looked at.
 *   5. Made by a person's account (not the importer's): the site's contributors.
 *   6. Made by the importer, yet in no seed file as they are now, and no
 *      lexicon lists it: drafted by AI (no reference means AI, 2026-12-27).
 *      Listed.
 *   7. Anything else: unknown, and listed.
 *
 * A file's source is the `source` key at its top when it has one. Without
 * one (every file older than #55) it goes by name: the open lexicons by
 * theirs, ChatGPT by its, and every other file was drafted by AI with Claude
 * (decided 2026-12-27 on #56).
 */
import { normalizeArabic } from '../../shared/utils/arabic'
import { AI_NAME, CONTRIBUTOR_SOURCE, KNOWN_SOURCES, UNKNOWN_SOURCE, type SeedSource, type SourceSpec } from '../../shared/utils/sources'

/** Undated, since nobody recorded when the older files were drafted. */
export const CLAUDE_DRAFTS = { slug: 'claude', kind: 'model', name: AI_NAME, model: 'Claude' } as const satisfies SourceSpec
export const CHATGPT_DRAFTS = { slug: 'chatgpt', kind: 'model', name: AI_NAME, model: 'ChatGPT' } as const satisfies SourceSpec

/**
 * The dialects each open lexicon actually gives (docs/seed/SOURCES.md).
 * Wiktionary's South Levantine is filed as palestinian, North Levantine as
 * levantine.
 */
export const LEXICON_DIALECTS: Record<string, readonly string[]> = {
  [KNOWN_SOURCES.maknuune.slug]: ['palestinian'],
  [KNOWN_SOURCES.peaceCorpsJordan.slug]: ['jordanian'],
  [KNOWN_SOURCES.wiktionary.slug]: ['egyptian', 'moroccan', 'gulf', 'hejazi', 'palestinian', 'levantine', 'tunisian'],
}

/** Whether a file with this source can vouch for a line of this dialect. */
export function vouchesFor(source: SeedSource, dialect: string): boolean {
  const dialects = LEXICON_DIALECTS[typeof source === 'string' ? source : source.slug]
  return !dialects || dialects.includes(dialect)
}

/**
 * Lexicon slug → the lines its raw data lists, as attestKey (lexicon-attestations.ts)
 * builds them. A lexicon missing here falls back to LEXICON_DIALECTS.
 */
export type Attested = Map<string, Set<string>>

/** The lexicons in the order their files were imported; the first that lists a line gets it. */
const LEXICONS = [KNOWN_SOURCES.maknuune, KNOWN_SOURCES.peaceCorpsJordan, KNOWN_SOURCES.wiktionary]

/** One link as /api/admin/link-sources lists it. Keys are normalised (normalizeArabic). */
export type LiveLink = {
  id: number
  headword: string
  headwordKey: string
  dialect: string
  form: string
  formKey: string
  spellingKeys: string[]
  createdBy: number | null
  source: string | null
  live: boolean
}

export type SeedFile = {
  name: string
  source?: SeedSource
  words: { headword: string, entries: { dialect: string, form: string, spellings?: string[] }[] }[]
}

/** What a link is filed under: a seed source, or one of the two the site keeps for itself. */
export type Target = SeedSource | typeof CONTRIBUTOR_SOURCE.slug | typeof UNKNOWN_SOURCE.slug

export type Plan = {
  /** slug → the source to send and the links it gets. */
  assign: Map<string, { source: Target, ids: number[] }>
  alreadySourced: number
  /** Readable lines for the report. */
  conflicts: string[]
  formOnly: string[]
  /** Credited to a lexicon that lists the line, though an earlier file made it. */
  cited: string[]
  contributors: string[]
  /** Made by the importer, in no seed file: filed as AI. */
  orphans: string[]
  unknown: string[]
}

/** The source a seed file stands for. */
export function sourceForFile(file: Pick<SeedFile, 'name' | 'source'>): SeedSource {
  // A file that names its source was imported with it, so the row exists: the slug is enough.
  if (file.source) return typeof file.source === 'string' ? file.source : file.source.slug
  const name = file.name
  if (name.includes('maknuune')) return KNOWN_SOURCES.maknuune
  if (name.includes('peace-corps-jordan')) return KNOWN_SOURCES.peaceCorpsJordan
  if (name.includes('wiktionary')) return KNOWN_SOURCES.wiktionary
  if (name.includes('chatgpt')) return CHATGPT_DRAFTS
  return CLAUDE_DRAFTS
}

export const slugOf = (t: Target) => typeof t === 'string' ? t : t.slug

/** words-02 before words-10 before words-100; a file without a number last. */
export function fileOrder(a: string, b: string): number {
  const n = (s: string) => Number(/words-(\d+)/.exec(s)?.[1] ?? Infinity)
  return n(a) - n(b) || a.localeCompare(b)
}

const key = (...parts: string[]) => parts.join('\u0000')

/** `carried`: a lexicon file's line in a dialect the lexicon does not have. */
type Claim = { file: string, source: SeedSource, carried?: true }

export function planBackfill(links: LiveLink[], files: SeedFile[], systemUserId: number | null, attested: Attested = new Map()): Plan {
  const vouches = (source: SeedSource, k: string, dialect: string) => {
    const lists = attested.get(typeof source === 'string' ? source : source.slug)
    return lists ? lists.has(k) : vouchesFor(source, dialect)
  }
  const exact = new Map<string, Claim[]>()
  const byForm = new Map<string, Claim[]>()
  for (const file of [...files].sort((a, b) => fileOrder(a.name, b.name))) {
    const own: Claim = { file: file.name, source: sourceForFile(file) }
    const carried: Claim = { file: file.name, source: CLAUDE_DRAFTS, carried: true }
    for (const w of file.words) {
      const hw = normalizeArabic(w.headword)
      for (const e of w.entries) {
        for (const form of [e.form, ...(e.spellings ?? [])]) {
          const f = normalizeArabic(form)
          const claim = vouches(own.source, key(hw, e.dialect, f), e.dialect) ? own : carried
          push(exact, key(hw, e.dialect, f), claim)
          push(byForm, key(e.dialect, f), claim)
        }
      }
    }
  }

  const plan: Plan = { assign: new Map(), alreadySourced: 0, conflicts: [], formOnly: [], cited: [], contributors: [], orphans: [], unknown: [] }
  const give = (target: Target, id: number) => {
    const slug = slugOf(target)
    const slot = plan.assign.get(slug) ?? { source: target, ids: [] }
    slot.ids.push(id)
    plan.assign.set(slug, slot)
  }

  for (const link of links) {
    if (link.source) { plan.alreadySourced++; continue }
    const label = `${link.headword} · ${link.dialect} · ${link.form} (#${link.id}${link.live ? '' : '، مخفي'})`
    const forms = [link.formKey, ...link.spellingKeys]

    const claims = ranked(forms.flatMap(f => exact.get(key(link.headwordKey, link.dialect, f)) ?? []))

    // Two lexicons list it (Maknuune and Wiktionary, both Palestinian): the one whose file brought it in.
    const listing = LEXICONS.filter(l => forms.some(f => attested.get(l.slug)?.has(key(link.headwordKey, link.dialect, f))))
    const brought = claims.find(c => !c.carried && listing.some(l => l.slug === slugOf(c.source)))
    const lexicon = listing.find(l => brought && l.slug === slugOf(brought.source)) ?? listing[0]
    if (lexicon) {
      const first = claims[0]
      if (first && slugOf(first.source) !== lexicon.slug) plan.cited.push(`${label}: ${lexicon.slug}, first in ${first.file}`)
      give(lexicon, link.id)
      continue
    }

    if (claims.length) {
      const first = claims[0]!
      const others = distinct(claims.filter(c => !c.carried && slugOf(c.source) !== slugOf(first.source)))
      if (others.length) plan.conflicts.push(`${label}: ${first.file} (kept), ${others.map(c => c.file).join(', ')}`)
      give(first.source, link.id)
      continue
    }

    const all = ranked(forms.flatMap(f => byForm.get(key(link.dialect, f)) ?? []))
    // A line a file carried along says nothing when another file has it.
    const loose = all.some(c => !c.carried) ? all.filter(c => !c.carried) : all
    const slugs = new Set(loose.map(c => slugOf(c.source)))
    if (slugs.size === 1) {
      plan.formOnly.push(`${label}: ${loose[0]!.file}`)
      give(loose[0]!.source, link.id)
      continue
    }

    if (link.createdBy != null && link.createdBy !== systemUserId) {
      plan.contributors.push(`${label}: account ${link.createdBy}`)
      give(CONTRIBUTOR_SOURCE.slug, link.id)
      continue
    }

    if (slugs.size === 0 && systemUserId != null && link.createdBy === systemUserId) {
      plan.orphans.push(label)
      give(CLAUDE_DRAFTS, link.id)
      continue
    }

    const why = slugs.size > 1 ? `this form is in several sources (${distinct(loose).map(c => c.file).join(', ')})` : 'in no seed file'
    plan.unknown.push(`${label}: ${why}${link.createdBy == null ? ', no account' : ''}`)
    give(UNKNOWN_SOURCE.slug, link.id)
  }
  return plan
}

function push<T>(map: Map<string, T[]>, k: string, v: T) {
  const list = map.get(k)
  if (list) list.push(v)
  else map.set(k, [v])
}

/** A file's own lines before the lines it carried along; within each, file order. */
function ranked(claims: Claim[]): Claim[] {
  return [...claims.filter(c => !c.carried), ...claims.filter(c => c.carried)]
}

/** One claim per file, in order. */
function distinct(claims: Claim[]): Claim[] {
  return [...new Map(claims.map(c => [c.file, c])).values()]
}
