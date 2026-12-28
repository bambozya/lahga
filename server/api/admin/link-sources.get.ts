import { eq } from 'drizzle-orm'
import { useDb, schema } from '../../db'

/**
 * Every link on the site with what the source backfill (#56,
 * `npm run backfill-sources`) matches on: headword, dialect, form and its other
 * spellings, the account that made it, and its source if it has one. Hidden
 * links too, so one brought back later is not left without a source. Admin or
 * the IMPORT_TOKEN bearer, like the importer; nothing is changed.
 */
export default defineEventHandler(async (event) => {
  await requireImporter(event)
  const db = await useDb()
  const rows = await db.select({
    id: schema.wordEntryLinks.id,
    headword: schema.words.headword,
    headwordKey: schema.words.headwordNormalized,
    dialect: schema.dialects.slug,
    entryId: schema.entries.id,
    form: schema.entries.form,
    formKey: schema.entries.formNormalized,
    createdBy: schema.wordEntryLinks.createdBy,
    source: schema.sources.slug,
    linkStatus: schema.wordEntryLinks.status,
    wordStatus: schema.words.status,
    entryStatus: schema.entries.status,
  })
    .from(schema.wordEntryLinks)
    .innerJoin(schema.words, eq(schema.words.id, schema.wordEntryLinks.wordId))
    .innerJoin(schema.entries, eq(schema.entries.id, schema.wordEntryLinks.entryId))
    .innerJoin(schema.dialects, eq(schema.dialects.id, schema.entries.dialectId))
    .leftJoin(schema.sources, eq(schema.sources.id, schema.wordEntryLinks.sourceId))
    .orderBy(schema.wordEntryLinks.id)

  const spellings = new Map<number, string[]>()
  for (const s of await db.select({ entryId: schema.entrySpellings.entryId, key: schema.entrySpellings.formNormalized }).from(schema.entrySpellings)) {
    spellings.set(s.entryId, [...spellings.get(s.entryId) ?? [], s.key])
  }

  return {
    systemUserId: await systemUserId(db),
    links: rows.map(r => ({
      id: r.id,
      headword: r.headword,
      headwordKey: r.headwordKey,
      dialect: r.dialect,
      form: r.form,
      formKey: r.formKey,
      spellingKeys: spellings.get(r.entryId) ?? [],
      createdBy: r.createdBy,
      source: r.source,
      live: r.linkStatus === 'active' && r.wordStatus === 'active' && r.entryStatus === 'active',
    })),
  }
})
