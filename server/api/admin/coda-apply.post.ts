import * as v from 'valibot'
import { and, eq, ne } from 'drizzle-orm'
import { useDb, schema } from '../../db'
import { readBody$ } from '../../utils/validate'
import { normalizeArabic } from '../../../shared/utils/arabic'
import { planCodaChange, type CodaChange, type CodaSkip } from '../../../shared/utils/coda'

/**
 * Writes the spellings the model reviewer accepted (#46), for
 * `npm run coda:apply`. Admin or the IMPORT_TOKEN bearer.
 *
 * Each change is checked by planCodaChange (shared/utils/coda.ts): only an
 * entry whose every live line is still an AI draft changes, and the line
 * stays a draft. The old spelling goes under «كتابات أخرى», the harakat move
 * onto the new letters, the pronunciation is left alone, and the edit is a
 * revision by the system account (or the admin) like any other, so it can be
 * reverted from the history. Everything else comes back as skipped, with the
 * reason, for a person.
 *
 * `dryRun` (the default) only reports. Running it twice changes nothing: the
 * second time every form is `same` or `changed`.
 */
const Body = v.object({
  dryRun: v.optional(v.boolean(), true),
  changes: v.pipe(v.array(v.object({
    entryId: v.pipe(v.number(), v.integer(), v.minValue(1)),
    from: v.pipe(v.string(), v.maxLength(200)),
    to: v.pipe(v.string(), v.maxLength(200)),
  })), v.minLength(1), v.maxLength(500)),
})

type Done = CodaChange & { formVocalized: string | null }
type Skipped = CodaChange & { reason: CodaSkip }

export default defineEventHandler(async (event) => {
  const admin = await requireImporter(event)
  const body = await readBody$(event, Body)
  const db = await useDb()
  // Looked up before the transaction: inside it, `db` would wait on `tx` for ever on PGlite's single connection.
  const actor = body.dryRun ? 0 : admin?.id ?? await systemUserId(db)

  return db.transaction(async (tx) => {
    const applied: Done[] = []
    const skipped: Skipped[] = []
    // An entry with two flags gets two changes from the same old form: the
    // first wins, the second waits for the next batch (in a dry run too).
    const touched = new Set<number>()
    for (const change of body.changes) {
      if (touched.has(change.entryId)) { skipped.push({ ...change, reason: 'changed' }); continue }
      const entry = await tx.query.entries.findFirst({ where: eq(schema.entries.id, change.entryId), with: { dialect: true } })
      const links = entry ? await tx.select({ status: schema.wordEntryLinks.status, needsReview: schema.wordEntryLinks.needsReview })
        .from(schema.wordEntryLinks).where(eq(schema.wordEntryLinks.entryId, entry.id)) : []
      const spellings = entry ? await spellingsOf(tx, entry.id) : []
      const clash = entry ? !!await tx.query.entries.findFirst({
        where: and(
          eq(schema.entries.dialectId, entry.dialectId),
          eq(schema.entries.formNormalized, normalizeArabic(change.to)),
          eq(schema.entries.status, 'active'),
          ne(schema.entries.id, entry.id),
        ),
      }) : false

      const plan = planCodaChange({ entry: entry ?? null, links, spellings, clash }, change)
      if ('skip' in plan) { skipped.push({ ...change, reason: plan.skip }); continue }
      applied.push({ ...change, to: plan.form, formVocalized: plan.formVocalized })
      touched.add(change.entryId)
      if (body.dryRun) continue

      const [updated] = await tx.update(schema.entries).set({
        form: plan.form, formNormalized: normalizeArabic(plan.form), formVocalized: plan.formVocalized, updatedAt: new Date(),
      }).where(eq(schema.entries.id, entry!.id)).returning()
      const stored = await replaceSpellings(tx, entry!.id, plan.form, plan.spellings)
      await recordRevision(tx, 'entry', entry!.id, {
        dialect: entry!.dialect.slug, form: updated!.form, formVocalized: updated!.formVocalized, pronunciation: updated!.pronunciation,
        spellings: stored, meaning: updated!.meaning, notes: updated!.notes,
      }, actor, `الكتابة الموحّدة (/spelling)، بمراجعة نموذج لغوي: كانت «${change.from}»`)
    }
    if (!body.dryRun && applied.length) {
      await logModeration(tx, actor, 'coda-apply', 'entry', 0, `${applied.length} كلمة كُتبت على الكتابة الموحّدة`)
    }
    return { applied, skipped }
  })
})
