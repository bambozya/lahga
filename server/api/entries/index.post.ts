import * as v from 'valibot'
import { and, eq, or, sql } from 'drizzle-orm'
import { useDb, schema } from '../../db'
import { readBody$ } from '../../utils/validate'
import { fields } from '../../utils/contribute'
import { normalizeArabic } from '../../../shared/utils/arabic'

/**
 * Adds how a dialect says an existing word: a new entry linked to that word.
 *
 * When the dialect already has the form under another word (#70), nothing is
 * saved until the person says which it is: the same word, so one entry under
 * both (`link`: that entry's id, as the import does for «زين» under جيد and
 * جميل), or another word that happens to be written alike (`separate`). The
 * 409 carries the entries to choose from.
 */
const Body = v.object({
  wordId: fields.id,
  dialect: fields.dialect,
  form: fields.form,
  formVocalized: fields.formVocalized,
  pronunciation: fields.pronunciation,
  spellings: fields.spellings,
  meaning: fields.meaning,
  notes: fields.notes,
  example: v.optional(v.object({ text: fields.text, gloss: fields.gloss })),
  link: v.optional(fields.id),
  separate: v.optional(v.boolean()),
})

export default defineEventHandler(async (event) => {
  const user = await requireContributor(event)
  const body = await readBody$(event, Body)
  const db = await useDb()
  const word = await db.query.words.findFirst({ where: and(eq(schema.words.id, body.wordId), eq(schema.words.status, 'active')) })
  if (!word) throw createError({ statusCode: 404, statusMessage: 'الكلمة غير موجودة' })
  const dialect = await findDialect(db, body.dialect)

  const { form, formVocalized } = resolveForm(body.form, body.formVocalized)
  const formNormalized = normalizeArabic(form)
  // A form somebody lists as another spelling of theirs is that entry, not a new one.
  const sameSpelling = db.select({ id: schema.entrySpellings.entryId }).from(schema.entrySpellings).where(eq(schema.entrySpellings.formNormalized, formNormalized))
  const duplicate = await db.select({ id: schema.entries.id }).from(schema.entries)
    .innerJoin(schema.wordEntryLinks, eq(schema.wordEntryLinks.entryId, schema.entries.id))
    .where(and(
      eq(schema.wordEntryLinks.wordId, word.id), eq(schema.wordEntryLinks.status, 'active'),
      eq(schema.entries.dialectId, dialect.id), or(eq(schema.entries.formNormalized, formNormalized), sql`${schema.entries.id} in ${sameSpelling}`), eq(schema.entries.status, 'active'),
    )).limit(1)
  if (duplicate.length) throw createError({ statusCode: 409, statusMessage: 'هذا الشكل مضاف بالفعل لهذه اللهجة' })

  // The same form in the same dialect under other words (#70).
  const elsewhere = await db.query.entries.findMany({
    where: and(eq(schema.entries.dialectId, dialect.id), eq(schema.entries.status, 'active'),
      or(eq(schema.entries.formNormalized, formNormalized), sql`${schema.entries.id} in ${sameSpelling}`)),
    with: { links: { with: { word: { columns: { id: true, slug: true, headword: true, status: true } } } } },
    limit: 6,
  })
  if (body.link) {
    const shared = elsewhere.find(e => e.id === body.link)
    if (!shared) throw createError({ statusCode: 400, statusMessage: 'هذا المدخل ليس بهذا الشكل في هذه اللهجة' })
    await db.transaction(async (tx) => {
      const [link] = await tx.insert(schema.wordEntryLinks).values({ wordId: word.id, entryId: shared.id, createdBy: user.id, needsReview: await startsUnchecked(tx, user, dialect.id), sourceId: await contributorSourceId(tx) }).returning()
      await recordRevision(tx, 'link', link!.id, { wordId: word.id, entryId: shared.id, needsReview: link!.needsReview, sourceId: link!.sourceId }, user.id)
      if (body.example) {
        const [ex] = await tx.insert(schema.examples).values({ entryId: shared.id, text: body.example.text, gloss: body.example.gloss || null, createdBy: user.id }).returning()
        await recordRevision(tx, 'example', ex!.id, { text: ex!.text, gloss: ex!.gloss }, user.id)
      }
    })
    return { id: shared.id, linked: true }
  }
  const existing = elsewhere.map(e => ({
    id: e.id, form: e.form,
    words: e.links.filter(l => l.status === 'active' && l.word.status === 'active').map(l => ({ slug: l.word.slug, headword: l.word.headword })),
  })).filter(e => e.words.length)
  if (existing.length && !body.separate) {
    throw createError({ statusCode: 409, statusMessage: 'لهذه اللهجة هذا الشكل بالفعل تحت كلمة أخرى', data: { existing } })
  }

  const id = await db.transaction(async (tx) => {
    const [entry] = await tx.insert(schema.entries).values({
      dialectId: dialect.id, form, formVocalized, formNormalized, pronunciation: body.pronunciation || null, meaning: body.meaning || null, notes: body.notes || null, createdBy: user.id,
    }).returning()
    const spellings = await replaceSpellings(tx, entry!.id, entry!.form, body.spellings)
    await recordRevision(tx, 'entry', entry!.id, { dialect: dialect.slug, form: entry!.form, formVocalized: entry!.formVocalized, pronunciation: entry!.pronunciation, spellings, meaning: entry!.meaning, notes: entry!.notes }, user.id)
    const [link] = await tx.insert(schema.wordEntryLinks).values({ wordId: word.id, entryId: entry!.id, createdBy: user.id, needsReview: await startsUnchecked(tx, user, dialect.id), sourceId: await contributorSourceId(tx) }).returning()
    await recordRevision(tx, 'link', link!.id, { wordId: word.id, entryId: entry!.id, needsReview: link!.needsReview, sourceId: link!.sourceId }, user.id)
    if (body.example) {
      const [ex] = await tx.insert(schema.examples).values({ entryId: entry!.id, text: body.example.text, gloss: body.example.gloss || null, createdBy: user.id }).returning()
      await recordRevision(tx, 'example', ex!.id, { text: ex!.text, gloss: ex!.gloss }, user.id)
    }
    return entry!.id
  })
  return { id }
})
