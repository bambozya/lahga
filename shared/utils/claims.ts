import { CONFIRM_SCORE, DISPUTE_VOTES, GUEST_WEIGHT } from '../config/rules'
import { shortName, type SourceKind } from './sources'
import { arabicDigits } from './arabic'

/**
 * How far a line has been confirmed (#57, R1.3; «The claim» in
 * docs/REFERENCE.md). A line is a claim: «this form, in this dialect, means
 * this word», stored on its link (word_entry_links). Its status is worked out
 * here from what the link already stores, never set by hand, so the word
 * page, the APIs, the data export and later the JSON-LD all say the same.
 *
 *   retired    the link is hidden or deleted
 *   disputed   weighted yes ≥ DISPUTE_VOTES and weighted no ≥ DISPUTE_VOTES
 *   confirmed  speakers stand behind it (below)
 *   cited      its source is a published lexicon, a `dictionary` or `wiki`
 *   draft      none of these
 *
 * Earlier rows win: a confirmed line from Wiktionary reads «confirmed», and
 * `cited` still says it is cited, so a page can show both.
 *
 * Confirmed is the rule the site already settles drafts by (settleDraft in
 * server/utils/votes.ts): members' net votes plus guests' at GUEST_WEIGHT
 * reaching CONFIRM_SCORE. A line that lost its draft mark without reaching it
 * was vouched for by staff or a dialect expert, or added by someone who
 * speaks for its dialect (server/utils/experts.ts); that counts too. A lexicon
 * line never carries the mark (decision 13), so for it only the votes count.
 * This reading of the mark holds once the AI lines nobody confirmed carry it
 * again (decision 15, POST /api/admin/claim-marks).
 */

export const CLAIM_STATUSES = ['draft', 'confirmed', 'cited', 'disputed', 'retired'] as const
export type ClaimStatus = typeof CLAIM_STATUSES[number]

/** What one link stores that the status is worked out from. */
export interface ClaimFacts {
  /** The link's own `status`; anything but `active` is retired. */
  linkStatus: string
  /** The kind of the link's source (schema.sources); null for a link #56 never reached. */
  sourceKind: SourceKind | null
  needsReview: boolean
  /** Members' votes on the link. */
  upvotes: number
  downvotes: number
  /** Guests' answers on the link (schema.guestVotes), one each. */
  guestUp: number
  guestDown: number
}

export interface Claim {
  status: ClaimStatus
  confirmed: boolean
  cited: boolean
  /** How many people said «yes»: members and guests, one each. Staff vouching without a vote adds none. */
  people: number
}

/** The two kinds of source that are citations in themselves (decision 13). */
export const isLexicon = (kind: SourceKind | null) => kind === 'dictionary' || kind === 'wiki'

export function claimStatus(f: ClaimFacts): Claim {
  const yes = f.upvotes + GUEST_WEIGHT * f.guestUp
  const no = f.downvotes + GUEST_WEIGHT * f.guestDown
  const cited = isLexicon(f.sourceKind)
  const confirmed = yes - no >= CONFIRM_SCORE || (!f.needsReview && !cited)
  const people = f.upvotes + f.guestUp
  const status: ClaimStatus = f.linkStatus !== 'active' ? 'retired'
    : yes >= DISPUTE_VOTES && no >= DISPUTE_VOTES ? 'disputed'
    : confirmed ? 'confirmed'
    : cited ? 'cited'
    : 'draft'
  return { status, confirmed, cited, people }
}

/**
 * The words a line's status reads as (#58, decision 16 in docs/REFERENCE.md).
 * A confirmed line names how many said «yes». One person or none can only
 * have confirmed it on their own word, as staff or an expert in the dialect
 * (claimStatus needs CONFIRM_SCORE otherwise), so it reads «متحدث موثوق».
 * A line both confirmed and cited says both.
 */
export function claimLabel(claim: Pick<Claim, 'status' | 'confirmed' | 'cited' | 'people'>, source: { slug: string, name: string } | null): string {
  const cited = claim.cited && source ? `موثّقة: ${shortName(source)}` : 'موثّقة'
  const confirmed = claim.people > 1 ? `أكّدها متحدثون (${arabicDigits(claim.people)})` : 'أكّدها متحدث موثوق'
  switch (claim.status) {
    case 'retired': return 'سُحبت'
    case 'disputed': return 'مختلف عليها'
    case 'confirmed': return claim.cited ? `${confirmed} · ${cited}` : confirmed
    case 'cited': return cited
    default: return 'مسودة آلية'
  }
}
