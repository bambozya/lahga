import { inArray, sql } from 'drizzle-orm'
import { schema } from '../db'
import type { Tx } from './contribute'
import { claimStatus, type Claim } from '../../shared/utils/claims'

/**
 * The status and the source of each line (#57, R1.3), worked out by
 * claimStatus (shared/utils/claims.ts) from what the links already store.
 * Two small extra queries, whatever the number of links: the sources table
 * (a handful of rows) and the guests' answers on these links.
 */

/** A line's source as readers and the APIs see it. Which model drafted it stays in the data export. */
export interface LineSource { slug: string, kind: string, name: string, url: string | null, licence: string | null }
export type Line = Claim & { source: LineSource | null }

/** The columns of a link (schema.wordEntryLinks) the status needs. */
export interface ClaimLink { id: number, status: string, needsReview: boolean, upvotes: number, downvotes: number, sourceId: number | null }

/** Above this many links the guests' answers are read whole instead of by id. */
const READ_ALL = 2000

export async function sourceRows(tx: Tx) {
  return tx.select().from(schema.sources)
}

/** Each link's guests' answers: id -> yes and no, one each. */
export async function guestTallies(tx: Tx, linkIds: number[] | 'all') {
  const g = schema.guestVotes
  const tally = new Map<number, { up: number, down: number }>()
  if (linkIds !== 'all' && !linkIds.length) return tally
  const rows = await tx.select({
    id: g.linkId,
    up: sql<number>`count(*) filter (where ${g.value} > 0)::int`,
    down: sql<number>`count(*) filter (where ${g.value} < 0)::int`,
  }).from(g)
    .where(linkIds === 'all' ? undefined : inArray(g.linkId, linkIds))
    .groupBy(g.linkId)
  for (const r of rows) tally.set(r.id, { up: Number(r.up), down: Number(r.down) })
  return tally
}

/** A line's claim without its source, for a response that gives the source a key of its own. */
export function claimOf({ status, confirmed, cited, people }: Line): Claim {
  return { status, confirmed, cited, people }
}

/** The status and source of every link given: link id -> line. */
export async function linesFor(tx: Tx, links: ClaimLink[]): Promise<Map<number, Line>> {
  const ids = [...new Set(links.map(l => l.id))]
  const [sources, guests] = await Promise.all([
    sourceRows(tx),
    guestTallies(tx, ids.length > READ_ALL ? 'all' : ids),
  ])
  const byId = new Map(sources.map(s => [s.id, s]))
  const lines = new Map<number, Line>()
  for (const l of links) {
    const s = l.sourceId == null ? undefined : byId.get(l.sourceId)
    const g = guests.get(l.id)
    const claim = claimStatus({
      linkStatus: l.status, sourceKind: s?.kind ?? null, needsReview: l.needsReview,
      upvotes: l.upvotes, downvotes: l.downvotes, guestUp: g?.up ?? 0, guestDown: g?.down ?? 0,
    })
    lines.set(l.id, { ...claim, source: s ? { slug: s.slug, kind: s.kind, name: s.name, url: s.url, licence: s.licence } : null })
  }
  return lines
}
