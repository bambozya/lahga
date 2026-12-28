import * as v from 'valibot'
import { sql } from 'drizzle-orm'
import { useDb } from '../../db'
import { readBody$ } from '../../utils/validate'
import { CONFIRM_SCORE, GUEST_WEIGHT } from '../../../shared/config/rules'

/**
 * Puts the draft mark (schema.wordEntryLinks.needsReview) where the status
 * rule says it belongs (#57, decisions 13 and 15 in docs/REFERENCE.md), for
 * `npm run claim-marks`. Admin or the IMPORT_TOKEN bearer.
 *
 * - Marks every link whose source is a language model, or unknown, that
 *   nobody confirmed. Before this, an AI line nobody marked counted as checked.
 *   A line counts as confirmed if a revision records the mark coming off
 *   («تأكيد…»: staff, an expert, or the votes), or if its weighted net votes
 *   reach CONFIRM_SCORE.
 * - Takes the mark off every link from a lexicon (`dictionary`, `wiki`): the
 *   source is its citation.
 *
 * Hidden and deleted links are included, so a line that comes back later
 * comes back as what it is. Running it twice changes nothing. `dryRun` (the
 * default) only counts.
 */
const Body = v.object({ dryRun: v.optional(v.boolean(), true) })

/** Links from a model or an unknown source that nobody confirmed and carry no mark. */
const unconfirmedAi = sql`
  select l.id, l.status = 'active' as live, s.slug
  from word_entry_links l join sources s on s.id = l.source_id
  where s.kind in ('model', 'unknown') and not l.needs_review
    and not exists (
      select 1 from revisions r
      where r.target_type = 'link' and r.target_id = l.id
        and r.data->>'needsReview' = 'false' and r.reason like 'تأكيد%'
    )
    and l.score + ${GUEST_WEIGHT}::numeric * coalesce((select sum(g.value) from guest_votes g where g.link_id = l.id), 0) < ${CONFIRM_SCORE}::numeric`

/** Links from a lexicon that carry the mark. */
const markedLexicon = sql`
  select l.id, l.status = 'active' as live, s.slug
  from word_entry_links l join sources s on s.id = l.source_id
  where s.kind in ('dictionary', 'wiki') and l.needs_review`

/** Links from a model that keep no mark because someone confirmed them. */
const confirmedAi = sql`
  select count(*)::int as n from word_entry_links l join sources s on s.id = l.source_id
  where s.kind in ('model', 'unknown') and not l.needs_review and l.status = 'active'`

type Row = { id: number, live: boolean, slug: string }

function tally(rows: Row[]) {
  const bySource: Record<string, { all: number, live: number }> = {}
  for (const r of rows) {
    const t = bySource[r.slug] ??= { all: 0, live: 0 }
    t.all++
    if (r.live) t.live++
  }
  return { all: rows.length, live: rows.filter(r => r.live).length, bySource }
}

export default defineEventHandler(async (event) => {
  const admin = await requireImporter(event)
  const body = await readBody$(event, Body)
  const db = await useDb()
  // Looked up before the transaction: inside it, `db` would wait on `tx` for ever on PGlite's single connection.
  const actor = body.dryRun ? 0 : admin?.id ?? await systemUserId(db)

  return db.transaction(async (tx) => {
    const toMark = rowsOf(await tx.execute(unconfirmedAi)) as Row[]
    const toClear = rowsOf(await tx.execute(markedLexicon)) as Row[]
    const [before] = rowsOf(await tx.execute(confirmedAi)) as { n: number }[]
    const report = {
      marked: tally(toMark),
      cleared: tally(toClear),
      // Live AI lines that stay unmarked: the confirmed ones.
      confirmedKept: Number(before?.n ?? 0) - tally(toMark).live,
    }
    if (body.dryRun) return report

    if (toMark.length) {
      await tx.execute(sql`update word_entry_links set needs_review = true where id in (select id from (${unconfirmedAi}) t)`)
      await logModeration(tx, actor, 'claim-marks', 'link', 0, `${toMark.length} سطراً آلياً لم يؤكده أحد صار مسودة`)
    }
    if (toClear.length) {
      await tx.execute(sql`update word_entry_links set needs_review = false where id in (select id from (${markedLexicon}) t)`)
      await logModeration(tx, actor, 'claim-marks', 'link', 0, `${toClear.length} سطراً من معجم منشور رُفعت عنه علامة المسودة`)
    }
    return report
  })
})
