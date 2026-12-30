import { eq } from 'drizzle-orm'
import { useDb, schema } from '../../db'
import { idParam } from '../../utils/validate'

/** A line follows its link through a new word slug or a merge (#63). */
export default defineEventHandler(async (event) => {
  const notFound = { statusCode: 404, statusMessage: 'السطر غير موجود' }
  const id = idParam(event, notFound.statusMessage)
  if (id > 2147483647 || String(id) !== getRouterParam(event, 'id')) throw createError(notFound)

  const db = await useDb()
  const link = await db.query.wordEntryLinks.findFirst({
    where: eq(schema.wordEntryLinks.id, id),
    columns: { status: true },
    with: {
      word: { columns: { id: true, slug: true, status: true } },
      entry: { columns: { status: true } },
    },
  })
  if (!link || link.word.status !== 'active') throw createError(notFound)

  // A retired line has no anchor, but its word can still be read.
  const fragment = link.status === 'active' && link.entry.status === 'active' ? `#c${id}` : ''
  const slug = link.word.slug ?? String(link.word.id)
  return sendRedirect(event, `/w/${encodeURIComponent(slug)}${fragment}`, 302)
})
