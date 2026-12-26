import { eq } from 'drizzle-orm'
import { schema } from '../db'
import { CONTRIBUTOR_SOURCE, sourceDifferences, type SeedSource } from '../../shared/utils/sources'
import type { Tx } from './contribute'

export type ResolvedSource = { id: number, slug: string, kind: string, name: string, isNew: boolean }

/**
 * The row a seed file's `source` stands for (#55). A slug must name a source
 * the site already has. A full definition is added the first time it is seen;
 * after that it must match what is stored, field for field, so two files never
 * quietly disagree about one source. `create: false` (the dry run) only looks:
 * a new definition comes back with id 0 and isNew.
 */
export async function resolveSource(tx: Tx, spec: SeedSource, { create }: { create: boolean }): Promise<ResolvedSource> {
  const slug = typeof spec === 'string' ? spec : spec.slug
  const row = await tx.query.sources.findFirst({ where: eq(schema.sources.slug, slug) })
  if (row) {
    // The same rule SourceDefinition applies, for a file that names such a row by its slug.
    if (row.kind === 'contributor' || row.kind === 'unknown') throw createError({ statusCode: 400, statusMessage: `المصدر ${slug} ليس لملفات الاستيراد: اذكر المصدر الذي جاءت منه الكلمات` })
    if (typeof spec !== 'string') {
      const diff = sourceDifferences(spec, row)
      if (diff.length) throw createError({ statusCode: 400, statusMessage: `المصدر ${slug} مسجّل ببيانات أخرى (${diff.join('، ')}): اكتب معرّفه وحده، أو صحّح التعريف ليطابق المسجّل` })
    }
    return { id: row.id, slug: row.slug, kind: row.kind, name: row.name, isNew: false }
  }
  if (typeof spec === 'string') throw createError({ statusCode: 400, statusMessage: `لا يوجد مصدر بالمعرّف ${slug}: اكتب تعريفه كاملاً في الملف` })
  if (!create) return { id: 0, slug, kind: spec.kind, name: spec.name, isNew: true }
  const [created] = await tx.insert(schema.sources).values({
    slug, kind: spec.kind, name: spec.name, url: spec.url ?? null, licence: spec.licence ?? null, model: spec.model ?? null, draftedOn: spec.draftedOn ?? null,
  }).onConflictDoNothing().returning()
  // Two imports defining the same new source at once: the other one won; use its row.
  if (!created) return resolveSource(tx, spec, { create })
  return { id: created.id, slug, kind: created.kind, name: created.name, isNew: true }
}

let contributorId: number | undefined

/** The source of every link made on the site (migration 0021 creates the row). */
export async function contributorSourceId(tx: Tx): Promise<number> {
  if (contributorId) return contributorId
  const found = await tx.query.sources.findFirst({ where: eq(schema.sources.slug, CONTRIBUTOR_SOURCE.slug) })
  // Remembered only once read back: a row inserted below could still be rolled back with `tx`.
  if (found) return (contributorId = found.id)
  const [created] = await tx.insert(schema.sources).values(CONTRIBUTOR_SOURCE).onConflictDoNothing().returning()
  const row = created ?? await tx.query.sources.findFirst({ where: eq(schema.sources.slug, CONTRIBUTOR_SOURCE.slug) })
  if (!row) throw new Error('the contributors source is missing')
  return row.id
}
