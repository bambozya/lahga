/**
 * Which lines each open lexicon actually lists, read from its own raw data
 * rather than from the seed files made from it (#56). The seed files carry a
 * word's older lines along with the lexicon's new ones, so only the raw data
 * can say «this dictionary has this form for this word». The backfill credits
 * the dictionary for such a line, even when an AI file drafted it first.
 *
 * Each reader returns keys made by attestKey(headword, dialect, form).
 */
import { normalizeArabic } from '../../shared/utils/arabic'

export const attestKey = (headword: string, dialect: string, form: string) =>
  [normalizeArabic(headword), dialect, normalizeArabic(form)].join('\u0000')

const strip = (s: string) => s.replace(/[\u064B-\u0652\u0670\u0640]/g, '').trim()

/**
 * Maknuune v1.0.1 (docs/seed/SOURCES.md), one row per Palestinian form. A form
 * counts for each of its MSA glosses, split on Maknuune's own `#`, the way
 * scripts/import-sources/maknuune.ts read them.
 */
export function maknuuneKeys(rows: { FORM?: string, LEMMA?: string, GLOSS_MSA?: string }[]): Set<string> {
  const keys = new Set<string>()
  for (const row of rows) {
    const form = strip(row.FORM || row.LEMMA || '')
    if (!form || !row.GLOSS_MSA) continue
    for (const gloss of row.GLOSS_MSA.split('#').map(strip).filter(Boolean)) keys.add(attestKey(gloss, 'palestinian', form))
  }
  return keys
}

/**
 * docs/seed/candidates/wiktionary-all.txt: one line per Wiktionary cluster
 * that became a word, `atom|pos <tab> headword <tab> how <tab> dialect:form/form  dialect:form`.
 * The forms are the cluster's before the two-per-dialect cap.
 */
export function wiktionaryKeys(text: string): Set<string> {
  const keys = new Set<string>()
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue
    const [, headword, , forms] = line.split('\t')
    if (!headword || !forms) continue
    for (const part of forms.trim().split(/\s{2,}/)) {
      const i = part.indexOf(':')
      if (i < 1) continue
      const dialect = part.slice(0, i)
      for (const form of part.slice(i + 1).split('/').filter(Boolean)) keys.add(attestKey(headword, dialect, form))
    }
  }
  return keys
}

/**
 * The hand-checked (headword, Jordanian form) pairs in
 * scripts/import-sources/peace-corps-jordan.ts, read from its source text so
 * the converter does not run.
 */
export function peaceCorpsKeys(source: string): Set<string> {
  const block = /const PAIRS[^=]*=\s*\[([\s\S]*?)\n\]/.exec(source)?.[1] ?? ''
  const keys = new Set<string>()
  for (const m of block.matchAll(/\[\s*'([^']+)'\s*,\s*'([^']+)'\s*\]/g)) keys.add(attestKey(m[1]!, 'jordanian', m[2]!))
  return keys
}
