import { and, eq, inArray, ne } from 'drizzle-orm'
import { useDb, schema } from '../../db'
import { looselySame } from '../../../shared/utils/fold'
import { bareForm } from '../../../shared/utils/arabic'

/**
 * The entries an entry could be folded into (#70), for the fold on the word
 * page: live entries of the same dialect that are the same word written
 * another way (looselySame: «اگعد» and «اقعد»), by their form or one of their
 * other spellings. With `form`, entries written loosely like that instead,
 * for when the spellings are further apart than search forgives. Each with
 * the words it hangs under, so a person sees which lines meet.
 */
export default defineEventHandler(async (event) => {
  await requireStaff(event)
  const q = getQuery(event)
  const entryId = Number(q.entryId)
  if (!Number.isInteger(entryId) || entryId < 1 || entryId > 2147483647) throw createError({ statusCode: 400, statusMessage: 'طلب غير صالح' })
  const typed = typeof q.form === 'string' ? bareForm(q.form.slice(0, 80)) : ''
  const db = await useDb()
  const entry = await db.query.entries.findFirst({ where: eq(schema.entries.id, entryId) })
  if (!entry || entry.status !== 'active') throw createError({ statusCode: 404, statusMessage: 'المدخل غير موجود' })
  const target = typed || entry.form
  if (!target) return []

  const live = and(eq(schema.entries.dialectId, entry.dialectId), eq(schema.entries.status, 'active'), ne(schema.entries.id, entry.id))
  const forms = await db.select({ id: schema.entries.id, form: schema.entries.form }).from(schema.entries).where(live)
  const spelled = await db.select({ id: schema.entrySpellings.entryId, form: schema.entrySpellings.form }).from(schema.entrySpellings)
    .innerJoin(schema.entries, eq(schema.entries.id, schema.entrySpellings.entryId)).where(live)
  const ids = [...new Set([...forms, ...spelled].filter(r => looselySame(r.form, target)).map(r => r.id))].slice(0, 12)
  if (!ids.length) return []

  const rows = await db.query.entries.findMany({
    where: inArray(schema.entries.id, ids),
    with: { spellings: true, links: { with: { word: { columns: { id: true, slug: true, headword: true, status: true } } } } },
  })
  return rows.map(e => ({
    id: e.id,
    form: e.form,
    spellings: e.spellings.map(s => s.form),
    words: e.links.filter(l => l.status === 'active' && l.word.status === 'active')
      .map(l => ({ id: l.word.id, slug: l.word.slug, headword: l.word.headword, draft: l.needsReview })),
  }))
})
