import { eq } from 'drizzle-orm'
import { useDb, schema } from '../../db'
import { idParam } from '../../utils/validate'

/** A line follows its link through a new word slug or a merge (#63). */
export default defineEventHandler(async (event) => {
  const notFound = { statusCode: 404, statusMessage: 'السطر غير موجود' }
  const id = idParam(event, notFound.statusMessage)
  if (id > 2147483647 || String(id) !== getRouterParam(event, 'id')) throw createError(notFound)

  const db = await useDb()
  const wordColumns = { id: true, slug: true, status: true, mergedInto: true } as const
  const link = await db.query.wordEntryLinks.findFirst({
    where: eq(schema.wordEntryLinks.id, id),
    columns: { status: true },
    with: {
      word: { columns: wordColumns },
      entry: { columns: { status: true } },
    },
  })
  if (!link) throw createError(notFound)

  // Duplicate lines stay on the absorbed word. Follow later merges too,
  // but never go through a hidden word or walk an unbounded chain.
  let word = link.word
  for (let hops = 0; hops < 8 && word.status === 'deleted' && word.mergedInto != null; hops++) {
    const next = await db.query.words.findFirst({ where: eq(schema.words.id, word.mergedInto), columns: wordColumns })
    if (!next) throw createError(notFound)
    word = next
  }
  if (word.status !== 'active') throw createError(notFound)

  // A retired line has no anchor, but its word can still be read.
  const fragment = word.id === link.word.id && link.status === 'active' && link.entry.status === 'active' ? `#c${id}` : ''
  const slug = word.slug ?? String(word.id)
  return sendRedirect(event, `/w/${encodeURIComponent(slug)}${fragment}`, 302)
})
