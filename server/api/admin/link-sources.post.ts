import * as v from 'valibot'
import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { useDb, schema } from '../../db'
import { readBody$ } from '../../utils/validate'
import { CONTRIBUTOR_SOURCE, SeedSource, UNKNOWN_SOURCE } from '../../../shared/utils/sources'
import { resolveSource } from '../../utils/sources'
import type { Tx } from '../../utils/contribute'

/**
 * Files links that have no source under one (#56, `npm run backfill-sources`).
 * Each assignment names a source, as a seed file would (a slug, or a full
 * definition that is added the first time), or one of the two the site keeps
 * for itself, `contributors` and `unknown`, plus the link ids it gets. A link
 * that already has a source keeps it, so a second run changes nothing.
 *
 * Admin or the IMPORT_TOKEN bearer. `dryRun` (the default) only counts.
 */
const Assignment = v.object({
  source: v.union([v.literal(CONTRIBUTOR_SOURCE.slug), v.literal(UNKNOWN_SOURCE.slug), SeedSource]),
  ids: v.pipe(v.array(v.pipe(v.number(), v.integer(), v.minValue(1))), v.minLength(1), v.maxLength(10_000)),
})
const Body = v.object({
  assignments: v.pipe(v.array(Assignment), v.minLength(1, 'القائمة فارغة'), v.maxLength(50)),
  dryRun: v.optional(v.boolean(), true),
})

export default defineEventHandler(async (event) => {
  const admin = await requireImporter(event)
  const body = await readBody$(event, Body)
  if (body.assignments.reduce((n, a) => n + a.ids.length, 0) > 10_000) {
    throw createError({ statusCode: 400, statusMessage: '10000 رابط كحد أقصى في المرة الواحدة' })
  }
  const db = await useDb()
  const create = !body.dryRun
  const actor = admin?.id ?? await systemUserId(db)

  return db.transaction(async (tx) => {
    const report = { updated: 0, alreadySourced: 0, missing: 0, sources: [] as { slug: string, name: string, isNew: boolean, links: number }[] }
    for (const a of body.assignments) {
      const source = await target(tx, a.source, create)
      const ids = [...new Set(a.ids)]
      const [row] = await tx.select({
        found: sql<number>`count(*)`,
        open: sql<number>`count(*) filter (where ${schema.wordEntryLinks.sourceId} is null)`,
      }).from(schema.wordEntryLinks).where(inArray(schema.wordEntryLinks.id, ids))
      const found = Number(row?.found ?? 0)
      const open = Number(row?.open ?? 0)
      if (create && open) {
        await tx.update(schema.wordEntryLinks).set({ sourceId: source.id })
          .where(and(inArray(schema.wordEntryLinks.id, ids), isNull(schema.wordEntryLinks.sourceId)))
      }
      report.updated += open
      report.alreadySourced += found - open
      report.missing += ids.length - found
      report.sources.push({ slug: source.slug, name: source.name, isNew: source.isNew, links: open })
    }
    if (create && report.updated) {
      await logModeration(tx, actor, 'link-sources', 'link', 0, `${report.updated} رابطاً نُسب إلى مصدر`)
    }
    return report
  })
})

/** The row an assignment stands for; the two site sources are found or made here. */
async function target(tx: Tx, source: v.InferOutput<typeof Assignment>['source'], create: boolean) {
  const own = source === CONTRIBUTOR_SOURCE.slug ? CONTRIBUTOR_SOURCE : source === UNKNOWN_SOURCE.slug ? UNKNOWN_SOURCE : null
  if (!own) return resolveSource(tx, source, { create })
  const row = await tx.query.sources.findFirst({ where: eq(schema.sources.slug, own.slug) })
  if (row) return { id: row.id, slug: row.slug, name: row.name, isNew: false }
  if (!create) return { id: 0, slug: own.slug, name: own.name, isNew: true }
  const [made] = await tx.insert(schema.sources).values(own).onConflictDoNothing().returning()
  const got = made ?? await tx.query.sources.findFirst({ where: eq(schema.sources.slug, own.slug) })
  if (!got) throw new Error(`the ${own.slug} source is missing`)
  return { id: got.id, slug: got.slug, name: got.name, isNew: !!made }
}
