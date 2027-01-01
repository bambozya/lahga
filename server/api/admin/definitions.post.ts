import * as v from 'valibot'
import { and, eq, inArray } from 'drizzle-orm'
import { useDb, schema } from '../../db'
import { readBody$ } from '../../utils/validate'
import { echoesWord, fields, recordRevision } from '../../utils/contribute'

/**
 * Fills in the definitions a person has checked (#22), for
 * `npm run definitions:apply`. Admin or the IMPORT_TOKEN bearer.
 *
 * The import sets a definition only when it creates a word, so a word that
 * is already there and has none needs this. It only ever fills an empty
 * definition, never replaces one: a word that has one by now, or is no longer
 * active, comes back as skipped, and so does a definition that breaks the
 * field's rules (Arabic script, 600 characters) or only repeats its headword
 * (echoesWord).
 *
 * Each write is a revision by the system account (or the admin), so it shows
 * in the word's history and can be reverted from there. A word with no history
 * yet first gets one revision of itself as it stands, as in the tidy step.
 *
 * `dryRun` (the default) only reports. Running it twice changes nothing: the
 * second time every word is `has-one`.
 */
const Body = v.object({
  dryRun: v.optional(v.boolean(), true),
  items: v.pipe(v.array(v.object({
    wordId: v.pipe(v.number(), v.integer(), v.minValue(1)),
    definition: v.pipe(v.string(), v.maxLength(2000)),
  })), v.minLength(1), v.maxLength(500)),
  reason: v.optional(v.pipe(v.string(), v.maxLength(200)), 'تعريف مسودّته من نموذج لغوي وراجعه المشرف'),
})

export type DefinitionSkip = 'gone' | 'has-one' | 'invalid' | 'echo' | 'twice'

export default defineEventHandler(async (event) => {
  const admin = await requireImporter(event)
  const body = await readBody$(event, Body)
  const db = await useDb()
  // Looked up before the transaction: inside it, `db` would wait on `tx` for ever on PGlite's single connection.
  const actor = body.dryRun ? 0 : admin?.id ?? await systemUserId(db)

  return db.transaction(async (tx) => {
    const written: { wordId: number, headword: string, definition: string }[] = []
    const skipped: { wordId: number, headword: string | null, reason: DefinitionSkip }[] = []
    const ids = [...new Set(body.items.map(i => i.wordId))]
    const words = new Map((await tx.select().from(schema.words).where(inArray(schema.words.id, ids))).map(w => [w.id, w]))
    const seen = new Set<number>()

    for (const item of body.items) {
      const word = words.get(item.wordId)
      const skip = (reason: DefinitionSkip) => skipped.push({ wordId: item.wordId, headword: word?.headword ?? null, reason })
      if (seen.has(item.wordId)) { skip('twice'); continue }
      seen.add(item.wordId)
      if (!word || word.status !== 'active') { skip('gone'); continue }
      if (word.definition?.trim()) { skip('has-one'); continue }
      const parsed = v.safeParse(fields.definition, item.definition)
      const definition = parsed.success ? parsed.output : undefined
      if (!definition) { skip('invalid'); continue }
      if (echoesWord(definition, word.headword)) { skip('echo'); continue }
      written.push({ wordId: word.id, headword: word.headword, definition })
    }

    if (!body.dryRun && written.length) {
      const history = await tx.selectDistinct({ id: schema.revisions.targetId }).from(schema.revisions)
        .where(and(eq(schema.revisions.targetType, 'word'), inArray(schema.revisions.targetId, written.map(w => w.wordId))))
      const hasHistory = new Set(history.map(r => r.id))
      for (const w of written) {
        const before = words.get(w.wordId)!
        if (!hasHistory.has(w.wordId)) await recordRevision(tx, 'word', w.wordId, wordData(before), actor, 'الحال قبل التعريف')
        const [after] = await tx.update(schema.words).set({ definition: w.definition, updatedAt: new Date() })
          .where(eq(schema.words.id, w.wordId)).returning()
        await recordRevision(tx, 'word', w.wordId, wordData(after!), actor, body.reason)
      }
      await logModeration(tx, actor, 'definitions', 'word', 0, `${written.length} تعريف — ${body.reason}`)
    }
    return { dryRun: body.dryRun, written, skipped }
  })
})

const wordData = (w: typeof schema.words.$inferSelect) => ({ headword: w.headword, definition: w.definition, kind: w.kind })
