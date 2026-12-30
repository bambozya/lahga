import { looseArabicKey, normalizeArabic } from './arabic'
import { resolveSpellings } from './spellings'

/**
 * Folding one entry into another (#70): two entries of one dialect that are
 * one word, «اگعد» beside «اقعد», become one. The entry folded in (`absorb`)
 * is retired; the one kept (`keep`) takes its lines, its examples and its
 * spelling. One entry under several words is what the link table is for
 * (server/api/admin/import.post.ts does the same for «زين», جيد and جميل).
 *
 * Its lines (word_entry_links) are claims, each with its own votes, draft
 * mark, source and citation address /c/<id>. So a line moves rather than
 * being copied: its `entry_id` changes and everything else stays. Only where
 * the kept entry already hangs under the same word is the absorbed line
 * retired. Its /c/<id> still leads to that word's page (server/routes/c), and
 * if it was checked while the kept line is still a draft, the kept line is
 * checked too: the two said the same thing.
 */

export interface FoldLink { id: number, wordId: number, status: string, needsReview: boolean }
export interface FoldEntry {
  id: number
  dialectId: number
  form: string
  status: string
  pronunciation: string | null
  meaning: string | null
  notes: string | null
  spellings: string[]
  links: FoldLink[]
}
export interface FoldInput {
  absorb: FoldEntry | null
  keep: FoldEntry | null
  /** The absorbed entry's examples. */
  examples: { id: number, status: string }[]
}

export type FoldRefusal =
  | 'gone' // one of the two is missing or no longer active
  | 'same' // the two are one entry
  | 'dialect' // two dialects: never one entry
  | 'retired-line' // the kept entry has a retired or hidden line under a word the absorbed one is live under

export const FOLD_REFUSAL_LABELS: Record<FoldRefusal, string> = {
  'gone': 'أحد المدخلين غير موجود أو محذوف',
  'same': 'المدخلان مدخل واحد',
  'dialect': 'المدخلان من لهجتين مختلفتين',
  'retired-line': 'للمدخل الباقي سطر محذوف أو مخفي تحت الكلمة نفسها: أعده أو احسمه أولاً',
}

export interface FoldPlan {
  /** Live lines of the absorbed entry that move to the kept one. */
  move: number[]
  /** Live lines retired because the kept entry already hangs under their word, each with the kept line. */
  retire: { linkId: number, keptLinkId: number }[]
  /** Kept lines that lose the draft mark, because the line retired beside them was checked. */
  check: number[]
  /** Live examples that move to the kept entry. */
  examples: number[]
  /** The kept entry's other spellings afterwards: its own, then the absorbed form and its spellings. */
  spellings: string[]
  /** Spellings that did not fit under the limit. */
  dropped: string[]
  /** The absorbed pronunciation, when the kept entry has none; otherwise null. */
  pronunciation: string | null
  /** What the absorbed entry said that is not carried over, for a person to copy by hand if it applies. */
  left: { meaning: string | null, notes: string | null }
}

export function planFold({ absorb, keep, examples }: FoldInput): { refuse: FoldRefusal, wordId?: number } | FoldPlan {
  if (!absorb || !keep || absorb.status !== 'active' || keep.status !== 'active') return { refuse: 'gone' }
  if (absorb.id === keep.id) return { refuse: 'same' }
  if (absorb.dialectId !== keep.dialectId) return { refuse: 'dialect' }

  const kept = new Map(keep.links.map(l => [l.wordId, l]))
  const plan: FoldPlan = { move: [], retire: [], check: [], examples: [], spellings: [], dropped: [], pronunciation: null, left: { meaning: null, notes: null } }
  for (const l of absorb.links) {
    if (l.status !== 'active') continue
    const twin = kept.get(l.wordId)
    if (!twin) { plan.move.push(l.id); continue }
    // The unique (word, entry) pair forbids a second line, and reviving the dead one is a person's call.
    if (twin.status !== 'active') return { refuse: 'retired-line', wordId: l.wordId }
    plan.retire.push({ linkId: l.id, keptLinkId: twin.id })
    if (!l.needsReview && twin.needsReview && !plan.check.includes(twin.id)) plan.check.push(twin.id)
  }
  plan.examples = examples.filter(x => x.status === 'active').map(x => x.id)

  const wanted = [...keep.spellings, absorb.form, ...absorb.spellings]
  plan.spellings = resolveSpellings(keep.form, wanted)
  plan.dropped = droppedSpellings(keep.form, wanted, plan.spellings)

  if (absorb.pronunciation && !keep.pronunciation) plan.pronunciation = absorb.pronunciation
  const differs = (a: string | null, b: string | null) => !!a?.trim() && a.trim() !== (b ?? '').trim()
  plan.left = {
    meaning: differs(absorb.meaning, keep.meaning) ? absorb.meaning : null,
    notes: differs(absorb.notes, keep.notes) ? absorb.notes : null,
  }
  return plan
}

/** What resolveSpellings() would have kept without its limit, less what it kept. */
function droppedSpellings(form: string, wanted: string[], stored: string[]): string[] {
  const seen = new Set(stored.map(normalizeArabic))
  const out: string[] = []
  for (const s of wanted) {
    const one = resolveSpellings(form, [s])[0]
    if (!one || seen.has(normalizeArabic(one))) continue
    seen.add(normalizeArabic(one))
    out.push(one)
  }
  return out
}

/**
 * Whether two spellings are one word written two ways, by the equivalences
 * search forgives (looseArabicKey: ت/ث, د/ذ, ض/ظ, ق/گ, a leading ال, a final
 * ا/ي/ه): «اگعد» and «اقعد», «دبانة» and «ذبانة». How the fold finds the
 * entry an entry most likely belongs to, before anyone types anything.
 */
export function looselySame(a: string, b: string): boolean {
  return looseArabicKey(normalizeArabic(a)) === looseArabicKey(normalizeArabic(b))
}
