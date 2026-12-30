/**
 * The model-reviewer pass over the spelling flags (#46): the batch lines it is
 * given, the answers it sends back, and the keep list. Pure, so
 * tests/unit/coda-review.test.ts can check it; the files are read and written
 * by scripts/coda-flags.ts and scripts/coda-apply.ts.
 */
import { bareForm, isArabicOnly } from '../../shared/utils/arabic'
import type { CodaRule, CodaVerdict } from '../../shared/utils/coda'

/** One flag as it goes into a batch. */
export type CodaItem = {
  entry_id: number
  dialect: string
  headword: string
  form: string
  rule: CodaRule
  suggestion: string
  evidence: string | null
}

/** A flag the reviewer answered, as stored in docs/seed/coda/verdicts.json. */
export type CodaVerdictRow = CodaItem & {
  verdict: CodaVerdict
  /** The spelling to write: the suggestion for «ok», the reviewer's own for «other». */
  to?: string
  why?: string
  batch: string
  at: string
  /** Set by coda:apply --commit: when the change was written, or why it was not. */
  applied?: string
  skipped?: string
}

/** A form the house style keeps although a rule flags it (scripts/lib/coda-keep.json). */
export type CodaKeep = { dialect: string, form: string, rule: CodaRule, why: string, at: string }

/** The same flag, whatever batch it sits in. */
export const codaKey = (i: Pick<CodaItem, 'entry_id' | 'rule' | 'form'>) => `${i.entry_id}|${i.rule}|${i.form}`

/** Whether the keep list says to leave this form alone. */
export function isKept(keep: CodaKeep[], i: Pick<CodaItem, 'dialect' | 'rule' | 'form'>): boolean {
  return keep.some(k => k.dialect === i.dialect && k.rule === i.rule && k.form === i.form)
}

/** A batch for the reviewer: one numbered line per flag, «N | dialect | headword | form | suggestion | rule». */
export function batchText(name: string, items: CodaItem[]): string {
  return [
    `# Lahga spelling review, ${name}. Brief: CODA-REVIEWER.md`,
    `# Answer each line as «N | ok», «N | other | spelling | why», «N | keep | why» or «N | unsure | why».`,
    ...items.map((i, n) => `${n + 1} | ${i.dialect} | ${i.headword} | ${i.form} | ${i.suggestion} | ${i.rule}`),
    '',
  ].join('\n')
}

export type CodaAnswer = { verdict: CodaVerdict, to?: string, why?: string }

/**
 * Reads the reviewer's answer to a batch of `count` lines. Anything it cannot
 * use is listed in `problems`, never guessed: an «other» without a bare Arabic
 * spelling, a number outside the batch, a word that is not a verdict.
 */
export function parseCodaAnswers(text: string, items: CodaItem[]): { answers: Map<number, CodaAnswer>, problems: string[] } {
  const answers = new Map<number, CodaAnswer>()
  const problems: string[] = []
  for (const line of text.split('\n')) {
    const parts = line.replace(/^`+|`+$/g, '').split('|').map(s => s.trim())
    if (!/^\d+$/.test(parts[0] ?? '')) continue
    const n = Number(parts[0])
    const item = items[n - 1]
    if (!item) { problems.push(`line ${n} is not in the batch`); continue }
    const word = (parts[1] ?? '').toLowerCase()
    if (word !== 'ok' && word !== 'other' && word !== 'keep' && word !== 'unsure') {
      problems.push(`line ${n}: «${parts[1] ?? ''}» is not ok / other / keep / unsure`)
      continue
    }
    if (word === 'other') {
      const to = bareForm(parts[2] ?? '')
      if (!to || to === '-' || !isArabicOnly(to)) { problems.push(`line ${n}: «other» needs a spelling in Arabic script`); continue }
      if (to === item.form) { answers.set(n, { verdict: 'keep', why: parts[3] || 'the reviewer gave the form itself' }); continue }
      answers.set(n, { verdict: 'other', to, ...(parts[3] ? { why: parts[3] } : {}) })
      continue
    }
    const why = parts[2] || undefined
    answers.set(n, { verdict: word, ...(word === 'ok' ? { to: item.suggestion } : {}), ...(why ? { why } : {}) })
  }
  return { answers, problems }
}
