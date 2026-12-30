import { bareForm, isArabicOnly, looseArabicKey, normalizeArabic } from './arabic'
import { resolveSpellings } from './spellings'

/**
 * The house style for `entries.form` (#46): one conventional spelling per
 * dialect word, following CODA* (Habash et al., LREC 2018,
 * https://aclanthology.org/L18-1574/). The rules that decide most cases are
 * on /spelling; this file holds the ones a script can check, so the review
 * pass over the existing forms (scripts/coda-flags.ts) and the page agree.
 *
 * A flag is a lead for a reviewer, never an automatic change: the form may
 * be a foreign word that keeps its گ, or a ه that really is a ه.
 */

export type CodaRule = 'gaf' | 'etymological' | 'taa-marbuta' | 'negation'

export interface CodaFlag {
  rule: CodaRule
  /** What the house style would write, when it can be guessed. */
  suggestion: string | null
  /** Why: the spelling elsewhere in the dictionary the guess leans on, if any. */
  evidence: string | null
}

/**
 * Letters dialect writers use for /g/ where the origin has ق; CODA* keeps ق and
 * the sound goes to the pronunciation field. گ (Gulf, Iraq), ڨ (Tunisia,
 * Algeria), and the two Moroccan ones: ݣ (U+0763) and ڭ (U+06AD).
 */
export const GAF_LETTERS = /[گڨݣڭ]/g

/** Negated pronouns keep ما attached (CODA* 6.4.4): ما + pronoun stem, no repeated alef. */
const NEGATED_PRONOUNS = new Set(['مانيش', 'ماهوش', 'ماهيش', 'ماحناش', 'ماهمش', 'مانتاش', 'مانتيش', 'مانتوش', 'مانتمش', 'ماناش', 'ماهياش', 'ماهواش', 'ماحنيش', 'مالناش', 'ماليش', 'مالوش', 'مالهاش', 'مالهمش', 'مالكش', 'مالكمش', 'ماعندوش', 'ماعنديش', 'ماعندهاش', 'ماعندكش', 'ماعندناش', 'ماعندهمش', 'ماعندكمش', 'ماعليش', 'مافيش', 'مافيهش', 'مافيهاش'])

/**
 * The spellings the dictionary already holds that a form's letters could be
 * folded into: the headword and the other forms of the same word, by the
 * loose key search uses (ت/ث, د/ذ, ض/ظ, ق/گ, a final ا/ي/ه). Given to
 * codaFlags() so a guess can point at a spelling that exists, not invent one.
 */
export type Neighbours = { headword: string, forms: string[] }

const ETYMOLOGICAL = /[ثذظق]/

/**
 * What the house style would question in one form. Order matters: a form
 * gets every flag that applies, so a reviewer sees the whole case at once.
 */
export function codaFlags(form: string, near: Neighbours = { headword: '', forms: [] }): CodaFlag[] {
  const flags: CodaFlag[] = []
  // Every other spelling the dictionary holds for this word, the form itself excepted.
  const candidates = [near.headword, ...near.forms].filter(c => c && c !== form)
  const key = looseArabicKey(normalizeArabic(form))
  // A spelling with the same loose key but the etymological letters: the guess.
  const twin = candidates.find(c => looseArabicKey(normalizeArabic(c)) === key && ETYMOLOGICAL.test(c) && normalizeArabic(c) !== normalizeArabic(form))

  if (GAF_LETTERS.test(form)) {
    GAF_LETTERS.lastIndex = 0
    const guess = form.replace(GAF_LETTERS, 'ق')
    flags.push({ rule: 'gaf', suggestion: guess, evidence: twin ?? null })
  }
  else if (twin && !ETYMOLOGICAL.test(form) && /[تدضز]/.test(form)) {
    // تلاتة beside ثلاثة, دهب beside ذهب: the sound changed, the letter should not.
    flags.push({ rule: 'etymological', suggestion: twin, evidence: twin })
  }

  if (/ه$/.test(form)) {
    // مدرسه for مدرسة: a final ه where the word the dictionary knows ends in ة.
    const taa = candidates.find(c => normalizeArabic(c) === normalizeArabic(form) && /ة$/.test(c))
    if (taa) flags.push({ rule: 'taa-marbuta', suggestion: form.replace(/ه$/, 'ة'), evidence: taa })
  }

  for (const word of form.split(' ')) {
    // ماقالش, مابيقولهاش: the negation particle ما is a word of its own (CODA* 6.4.4), except on a pronoun.
    if (/^ما[^\s]{2,}ش$/.test(word) && !NEGATED_PRONOUNS.has(normalizeArabic(word).replace(/^ما/, 'ما'))) {
      flags.push({ rule: 'negation', suggestion: form.replace(word, `ما ${word.slice(2)}`), evidence: null })
      break
    }
  }
  return flags
}

/** The rules, named for a report. */
export const CODA_RULE_LABELS: Record<CodaRule, string> = {
  'gaf': 'گ ڨ ݣ ڭ for a historical ق',
  'etymological': 'ت د ض ز for a historical ث ذ ظ ق',
  'taa-marbuta': 'final ه for ة',
  'negation': 'ما attached to the verb',
}

// ---------- settling the flags (#46) ----------

/**
 * What the model reviewer answers on one flag (scripts/coda-flags.ts batch):
 * take the suggestion, take another spelling, keep the form (the rule
 * misfires), or not sure. Only the first two change anything.
 */
export type CodaVerdict = 'ok' | 'other' | 'keep' | 'unsure'

/** One spelling change: the entry, its form as the reviewer saw it, the form to write. */
export interface CodaChange { entryId: number, from: string, to: string }

/** Why a change was not made. Each one is left for a person, on the word page. */
export type CodaSkip =
  | 'gone' // the entry is hidden or deleted, or no live line uses it
  | 'changed' // the form is no longer the one the reviewer saw
  | 'same' // the new spelling is the form already
  | 'invalid' // not a bare Arabic spelling
  | 'not-draft' // a line on it is cited or confirmed: a person decides
  | 'exists' // the dialect already has an entry with that spelling: a merge, by hand
  | 'vowelled' // its harakat cannot be carried over letter for letter

export const CODA_SKIP_LABELS: Record<CodaSkip, string> = {
  'gone': 'hidden, deleted or on no live line',
  'changed': 'the form changed since the batch',
  'same': 'already spelt that way',
  'invalid': 'not a bare Arabic spelling',
  'not-draft': 'a line on it is cited or confirmed',
  'exists': 'the dialect has an entry with that spelling already (merge by hand)',
  'vowelled': 'its harakat cannot be carried over',
}

/**
 * The vowelled spelling moved onto the new letters: يِگُول → يِقُول. Only
 * when the two spellings have as many letters and the old harakat sit on the
 * old form; otherwise null, and the change is left to a person.
 */
export function revowel(vocalized: string, from: string, to: string): string | null {
  const f = [...from]
  const t = [...to]
  if (f.length !== t.length) return null
  let i = 0
  let out = ''
  for (const ch of vocalized.normalize('NFKC')) {
    if (bareForm(ch) === '' && ch.trim()) { out += ch; continue }
    if (ch !== f[i]) return null
    out += t[i++]
  }
  return i === f.length ? out : null
}

export interface CodaTarget {
  /** The entry as it is now, null if there is none. */
  entry: { form: string, formVocalized: string | null, status: string } | null
  /** Every line (word_entry_links) that uses the entry. */
  links: { status: string, needsReview: boolean }[]
  /** Its other spellings now. */
  spellings: string[]
  /** Whether another live entry of the same dialect is already spelt `to`. */
  clash: boolean
}

export type CodaPlan =
  | { skip: CodaSkip }
  | { form: string, formVocalized: string | null, spellings: string[] }

/**
 * Whether a reviewed spelling may be written, and what the entry becomes.
 * It may only on an entry every live line of which is still an AI draft: the
 * line stays a draft afterwards (a model's verdict confirms nothing), and a
 * cited or confirmed line is never touched by a script. The old spelling
 * moves under «كتابات أخرى» so search still finds it; the pronunciation
 * field is left alone.
 */
export function planCodaChange(target: CodaTarget, change: CodaChange): CodaPlan {
  const { entry } = target
  const live = target.links.filter(l => l.status === 'active')
  if (!entry || entry.status !== 'active' || !live.length) return { skip: 'gone' }
  if (entry.form !== change.from) return { skip: 'changed' }
  const to = change.to.normalize('NFKC').replace(/\s+/g, ' ').trim()
  if (!to || to.length > 80 || !isArabicOnly(to) || bareForm(to) !== to) return { skip: 'invalid' }
  if (to === entry.form) return { skip: 'same' }
  if (live.some(l => !l.needsReview)) return { skip: 'not-draft' }
  if (target.clash) return { skip: 'exists' }
  let formVocalized: string | null = null
  if (entry.formVocalized) {
    formVocalized = revowel(entry.formVocalized, entry.form, to)
    if (!formVocalized) return { skip: 'vowelled' }
  }
  return { form: to, formVocalized, spellings: resolveSpellings(to, [...target.spellings, entry.form]) }
}
