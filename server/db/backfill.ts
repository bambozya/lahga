import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { Db } from './index'
import * as schema from './schema'
import { uniqueSlug } from '../utils/slug'

/**
 * Fills in words.slug for any row that does not have one yet (docs/REACH.md,
 * Phase R5) — the backfill the plan calls for, run here rather than as a
 * one-off script so it needs no manual step on deploy: a fresh database has
 * nothing to do, and an existing one catches up once on the first startup
 * after this shipped, exactly the way seedIfEmpty and ensureDevAdmin already
 * do in this file.
 *
 * Rows are done one at a time, not in parallel: uniqueSlug checks the slug
 * column for a clash, and two rows racing to claim the same base slug at once
 * would both see it free and collide on insert.
 */
export async function backfillWordSlugs(db: Db): Promise<void> {
  const rows = await db.select({ id: schema.words.id, headword: schema.words.headword })
    .from(schema.words).where(isNull(schema.words.slug))
  if (!rows.length) return

  console.log(`[lahga] backfilling slugs for ${rows.length} word(s)`)
  for (const row of rows) {
    const slug = await uniqueSlug(db, row.headword)
    await db.update(schema.words).set({ slug }).where(eq(schema.words.id, row.id))
  }
}

/** A merge as the moderation log has it: the kept word, the reason with its counts after a colon. */
export interface MergeLog { keepId: number, reason: string | null, at: number }
/** A revision that set a word's status, oldest to newest by revisionNo. */
export interface StatusRevision { wordId: number, revisionNo: number, status: string, reason: string | null, at: number }
export interface MergedIntoPlan {
  set: { wordId: number, keepId: number, reason: string }[]
  skipped: { wordId: number, why: string }[]
}

/** The reason merge-words gives the absorbed word's revision: «دمج «…» في «…»». */
const MERGE_REASON = /^دمج «.*» في «.*»$/su

/**
 * Which deleted words a merge retired, and the word each one went into (#69).
 *
 * Every merge-words call writes, in one transaction, a revision on the absorbed
 * word (status deleted, reason «دمج «…» في «…»») and a moderation log row on the
 * kept word with the same reason plus its counts. A transaction has one now(),
 * so the two rows share their timestamp to the microsecond; that and the
 * reason pair them.
 *
 * A word counts only if the newest revision that set its status is that merge:
 * one restored after a merge and deleted again later went away for another
 * reason. A word deleted by hand or by an import is not a merge and is left
 * out without a word; only a merge that cannot be paired is reported.
 */
export function planMergedInto(candidates: number[], revisions: StatusRevision[], logs: MergeLog[], existing: Set<number>): MergedIntoPlan {
  const latest = new Map<number, StatusRevision>()
  for (const r of revisions) {
    const seen = latest.get(r.wordId)
    if (!seen || r.revisionNo > seen.revisionNo) latest.set(r.wordId, r)
  }
  const plan: MergedIntoPlan = { set: [], skipped: [] }
  for (const wordId of candidates) {
    const r = latest.get(wordId)
    if (!r || r.status !== 'deleted' || !r.reason || !MERGE_REASON.test(r.reason)) continue
    const keeps = [...new Set(logs.filter(l => l.at === r.at && l.reason?.startsWith(`${r.reason}:`)).map(l => l.keepId))]
    if (keeps.length !== 1) {
      plan.skipped.push({ wordId, why: keeps.length ? `${keeps.length} merges match` : 'no merge in the log' })
      continue
    }
    const keepId = keeps[0]!
    if (keepId === wordId) plan.skipped.push({ wordId, why: 'merged into itself' })
    else if (!existing.has(keepId)) plan.skipped.push({ wordId, why: `kept word ${keepId} is missing` })
    else plan.set.push({ wordId, keepId, reason: r.reason })
  }
  return plan
}

/**
 * Fills in words.merged_into for the merges made before it existed (#69), so a
 * line those merges left behind still leads somewhere (server/routes/c/[id].get.ts).
 * Run on startup like backfillWordSlugs: once there is nothing left to pair it
 * reads one short list of deleted words and stops. Each filled word gets a
 * revision, like any other change.
 */
export async function backfillMergedInto(db: Db): Promise<void> {
  const candidates = (await db.select({ id: schema.words.id }).from(schema.words)
    .where(and(eq(schema.words.status, 'deleted'), isNull(schema.words.mergedInto)))).map(w => w.id)
  if (!candidates.length) return

  const status = sql<string>`${schema.revisions.data} ->> 'status'`
  const [revisions, logs] = await Promise.all([
    db.select({ wordId: schema.revisions.targetId, revisionNo: schema.revisions.revisionNo, status, reason: schema.revisions.reason, at: schema.revisions.createdAt })
      .from(schema.revisions)
      .where(and(eq(schema.revisions.targetType, 'word'), inArray(schema.revisions.targetId, candidates), sql`${status} is not null`)),
    db.select({ keepId: schema.moderationLog.targetId, reason: schema.moderationLog.reason, at: schema.moderationLog.createdAt })
      .from(schema.moderationLog)
      .where(and(eq(schema.moderationLog.action, 'merge'), eq(schema.moderationLog.targetType, 'word'))),
  ])
  if (!logs.length) return
  const keepIds = [...new Set(logs.map(l => l.keepId))]
  const existing = new Set((await db.select({ id: schema.words.id }).from(schema.words).where(inArray(schema.words.id, keepIds))).map(w => w.id))

  const plan = planMergedInto(
    candidates,
    revisions.map(r => ({ ...r, at: r.at.getTime() })),
    logs.map(l => ({ ...l, at: l.at.getTime() })),
    existing,
  )
  for (const s of plan.skipped) console.warn(`[lahga] merged_into: word ${s.wordId} left empty, ${s.why}`)
  if (!plan.set.length) return

  console.log(`[lahga] backfilling merged_into for ${plan.set.length} merged word(s)`)
  await db.transaction(async (tx) => {
    for (const { wordId, keepId, reason } of plan.set) {
      const [done] = await tx.update(schema.words).set({ mergedInto: keepId })
        .where(and(eq(schema.words.id, wordId), isNull(schema.words.mergedInto))).returning({ id: schema.words.id })
      if (!done) continue
      const [row] = await tx.select({ n: sql<number>`coalesce(max(${schema.revisions.revisionNo}), 0)` }).from(schema.revisions)
        .where(and(eq(schema.revisions.targetType, 'word'), eq(schema.revisions.targetId, wordId)))
      await tx.insert(schema.revisions).values({
        targetType: 'word', targetId: wordId, revisionNo: Number(row?.n ?? 0) + 1,
        data: { mergedInto: keepId }, authorId: null, reason: `${reason} (استدراك، #69)`,
      })
    }
  })
}
