import { eq } from 'drizzle-orm'
import { useDb, schema } from '../db'
import { dialectTag } from '../../shared/utils/dialectTags'
import { EXPORT_MAX_AGE_MS } from '../../shared/config/rules'
import { CLAIM_STATUSES, type ClaimStatus } from '../../shared/utils/claims'
import { linesFor, sourceRows } from './claims'

/**
 * The whole public dictionary as one plain object (docs/DISCOVERY.md): what
 * /data/lahga.json and /data/entries.csv serve, and what a dataset card on
 * Hugging Face or GitHub is built from. Active rows only; no accounts, votes
 * or revision history. Every word carries its own URL as `source`, so a row
 * copied out of the file still says where it came from. Every form carries
 * `needs_review`, the site's own «لم يتحقق منها متحدّث بعد» mark
 * (schema.wordEntryLinks.needsReview): a form drafted by a language model that
 * no speaker has confirmed yet. Whoever builds on the file can leave those out.
 * Every form also carries its status and its source (#57, R1.3): `status` as
 * claimStatus works it out (shared/utils/claims.ts), with `confirmed`, `cited`
 * and `people` beside it, and `line_source`, the slug of one of the `sources`
 * listed at the top, which name the model for a machine draft. (`source` on a
 * word is older and means the page the row was copied from.)
 *
 * Built once and kept in memory for an hour, or until content changes
 * (server/plugins/page-cache-purge.ts calls invalidateExport). At the site's
 * size the build is one relational query; the memo is there so a crawler
 * fetching the file every few minutes does not repeat it.
 */
export interface ExportDialect { id: number, slug: string, name: string, language: string, parent: string | null, description: string | null, url: string }
export interface ExportExample { id: number, text: string, gloss: string | null }
export interface ExportEntry {
  id: number, form: string, form_vocalized: string | null, pronunciation: string | null, spellings: string[], dialect: string, language: string, meaning: string | null, notes: string | null, needs_review: boolean,
  status: ClaimStatus, confirmed: boolean, cited: boolean, people: number, line_source: string | null,
  examples: ExportExample[]
}
export interface ExportSource { slug: string, kind: string, name: string, url: string | null, licence: string | null, model: string | null, drafted_on: string | null }
export interface ExportWord { id: number, slug: string, headword: string, kind: 'word' | 'phrase' | 'proverb', definition: string | null, source: string, updated: string, entries: ExportEntry[] }
export interface ExportData {
  meta: {
    name: string, url: string, description: string, license: string, attribution: string,
    generated: string, words: number, entries: number, examples: number, dialects: number,
    /** How many of `entries` carry `needs_review`. */
    needs_review: number,
    /** How many of `dialects` have at least one form; the rest are listed and still empty. */
    dialects_with_forms: number,
    /** How many of `entries` have each status. */
    statuses: Record<ClaimStatus, number>,
  }
  sources: ExportSource[]
  dialects: ExportDialect[]
  words: ExportWord[]
}

let memo: { at: number, data: ExportData } | undefined

export function invalidateExport() { memo = undefined }

export async function loadExport(): Promise<ExportData> {
  if (memo && Date.now() - memo.at < EXPORT_MAX_AGE_MS) return memo.data
  const site = useRuntimeConfig().public.siteUrl.replace(/\/$/, '')
  const db = await useDb()

  const [dialectRows, wordRows] = await Promise.all([
    db.query.dialects.findMany({ where: eq(schema.dialects.active, 1), with: { parent: true }, orderBy: schema.dialects.sortOrder }),
    db.query.words.findMany({
      where: eq(schema.words.status, 'active'),
      orderBy: schema.words.id,
      with: { links: { with: { entry: { with: { dialect: true, examples: true, spellings: true } } } } },
    }),
  ])

  // Every link, once, for its status and source (server/utils/claims.ts).
  const lines = await linesFor(db, wordRows.flatMap(w => w.links.filter(l => l.status === 'active' && l.entry.status === 'active')))
  const sources: ExportSource[] = (await sourceRows(db))
    .filter(s => [...lines.values()].some(l => l.source?.slug === s.slug))
    .map(s => ({ slug: s.slug, kind: s.kind, name: s.name, url: s.url, licence: s.licence, model: s.model, drafted_on: s.draftedOn }))
  const statuses = Object.fromEntries(CLAIM_STATUSES.map(k => [k, 0])) as Record<ClaimStatus, number>

  const dialects: ExportDialect[] = dialectRows.map(d => ({
    id: d.id, slug: d.slug, name: d.nameAr, language: dialectTag(d.slug),
    parent: d.parent?.slug ?? null, description: d.descriptionAr, url: `${site}/d/${d.slug}`,
  }))

  let entryCount = 0
  let exampleCount = 0
  let reviewCount = 0
  const filled = new Set<string>()
  const words: ExportWord[] = wordRows.map((w) => {
    const entries: ExportEntry[] = w.links
      .filter(l => l.status === 'active' && l.entry.status === 'active')
      .map((l) => {
        // The mark sits on the link, not the entry: a form is drafted as the
        // way to say this word, and may be long confirmed under another.
        const e = l.entry
        const examples = e.examples.filter(x => x.status === 'active').map(x => ({ id: x.id, text: x.text, gloss: x.gloss }))
        exampleCount += examples.length
        if (l.needsReview) reviewCount++
        filled.add(e.dialect.slug)
        const line = lines.get(l.id)!
        statuses[line.status]++
        return {
          id: e.id, form: e.form, form_vocalized: e.formVocalized, pronunciation: e.pronunciation, spellings: e.spellings.map(s => s.form), dialect: e.dialect.slug, language: dialectTag(e.dialect.slug), meaning: e.meaning, notes: e.notes, needs_review: l.needsReview,
          status: line.status, confirmed: line.confirmed, cited: line.cited, people: line.people, line_source: line.source?.slug ?? null,
          examples,
        }
      })
    entryCount += entries.length
    return {
      id: w.id, slug: w.slug ?? String(w.id), headword: w.headword, kind: w.kind, definition: w.definition,
      source: `${site}/w/${encodeURIComponent(w.slug ?? String(w.id))}`,
      updated: (w.updatedAt ?? w.createdAt).toISOString().slice(0, 10),
      entries,
    }
  })

  const data: ExportData = {
    meta: {
      name: 'لهجة: معجم اللهجات العربية',
      url: site,
      description: 'كلمات وعبارات وأمثال من اللهجات العربية، مجموعة تحت المعنى الذي تقوله، كل منها منسوب إلى لهجته. عناوين المعاني بالفصحى.',
      license: 'https://creativecommons.org/licenses/by-sa/4.0/',
      attribution: `لهجة، معجم اللهجات العربية (${site})، برخصة CC BY-SA 4.0`,
      generated: new Date().toISOString(),
      words: words.length, entries: entryCount, examples: exampleCount, dialects: dialects.length,
      needs_review: reviewCount, dialects_with_forms: filled.size, statuses,
    },
    sources,
    dialects,
    words,
  }
  memo = { at: Date.now(), data }
  return data
}

/** One row per dialect form, the shape a spreadsheet or a training set wants. */
export function entriesCsv(data: ExportData): string {
  const names = new Map(data.dialects.map(d => [d.slug, d.name]))
  const sourceNames = new Map(data.sources.map(s => [s.slug, s.name]))
  const cell = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const header = ['headword', 'kind', 'definition', 'form', 'form_vocalized', 'pronunciation', 'spellings', 'dialect', 'dialect_name', 'language', 'meaning', 'notes', 'entry_id', 'word_id', 'source', 'license', 'needs_review', 'status', 'people', 'line_source', 'line_source_name']
  const lines = [header.join(',')]
  for (const w of data.words) {
    for (const e of w.entries) {
      lines.push([w.headword, w.kind, w.definition, e.form, e.form_vocalized, e.pronunciation, e.spellings.join('، '), e.dialect, names.get(e.dialect) ?? '', e.language, e.meaning, e.notes, e.id, w.id, w.source, 'CC BY-SA 4.0', e.needs_review, e.status, e.people, e.line_source, e.line_source ? sourceNames.get(e.line_source) ?? '' : ''].map(cell).join(','))
    }
  }
  // A byte-order mark, so a spreadsheet opened by double-click reads the Arabic.
  return '﻿' + lines.join('\r\n') + '\r\n'
}
