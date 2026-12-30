import { sql } from 'drizzle-orm'
import type { AnyColumn } from 'drizzle-orm'
import { formKey, slugify, SLUG_PUNCTUATION } from '../../shared/utils/arabic'

/**
 * A dialect form's own page (/f/دلوقتي): the other way into the dictionary.
 * A word page answers «how do you say الآن in the dialects?»; a form page
 * answers «what does دلوقتي mean?», which is what people type into a search
 * box when they hear a word they do not know.
 *
 * One page per spelling, not per dialect: «للحين» is Gulf and Najdi alike,
 * and «عيش» is bread in Cairo and rice in the Gulf — one page says both.
 */

/** formKey() in SQL, computed from entries.form_normalized (already normalised). */
export const formKeySql = (col: AnyColumn) =>
  sql`btrim(regexp_replace(translate(${col}, ${SLUG_PUNCTUATION}, ''), ${'\\s+'}, ' ', 'g'))`

/**
 * The spelling a page is titled and addressed by, when several meet on one
 * key (هلق، هلّق): the one written most often, then the best-supported.
 */
export function canonicalForm(rows: { form: string, score: number }[]): string {
  const tally = new Map<string, { n: number, score: number }>()
  for (const r of rows) {
    const t = tally.get(r.form) ?? tally.set(r.form, { n: 0, score: -Infinity }).get(r.form)!
    t.n++
    t.score = Math.max(t.score, r.score)
  }
  return [...tally.entries()].sort(([a, x], [b, y]) => y.n - x.n || y.score - x.score || a.localeCompare(b))[0]![0]
}

/** A form's address: the spelling itself, as a word's slug is its headword. */
export const formSlug = (form: string) => slugify(form)

/**
 * Whether a form page may be offered to search engines (the content rule,
 * README.md): only if at least one of its meanings is a spelling the MSA
 * word does not already have, since «معنى أرجوحة: أرجوحة» says nothing.
 * Everything else still answers, as `noindex`. A draft counts like any other
 * line: every page stays open to search engines, and a draft is marked on the
 * page, not hidden from them (decision 12 in docs/REFERENCE.md, applied
 * 2026-12-28 with #57, when most lines became drafts again).
 */
export function isIndexable(key: string, headwords: string[]) {
  return headwords.some(h => formKey(h) !== key)
}
