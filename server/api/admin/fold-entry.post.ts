import * as v from 'valibot'
import { eq, inArray } from 'drizzle-orm'
import { useDb, schema } from '../../db'
import { readBody$ } from '../../utils/validate'
import { FOLD_REFUSAL_LABELS, planFold, type FoldEntry } from '../../../shared/utils/fold'

/**
 * Folds one entry into another of the same dialect (#70), for an admin or a
 * moderator, from the word page: what to do when the dialect has «اگعد» and
 * «اقعد» as two entries that are one word. planFold (shared/utils/fold.ts)
 * decides; this writes it, in one transaction:
 *
 * - each live line of the absorbed entry moves to the kept one, keeping its
 *   id, votes, draft mark, source and /c/<id>; where the kept entry already
 *   hangs under that word, the line is retired instead (and a checked one
 *   checks the kept line beside it);
 * - its examples move too;
 * - its form and other spellings go under the kept entry's «كتابات أخرى»,
 *   so search and its form page still find it; its pronunciation is taken
 *   only when the kept entry has none;
 * - it is marked `deleted`.
 *
 * Every change is a revision, and the fold is one line in the moderation
 * log. A meaning or note the absorbed entry had is not carried over, since it
 * may belong to one word only; the report gives it back for a person to copy.
 * `dryRun` (the default) only reports.
 */
const Body = v.object({
  absorbId: v.pipe(v.number(), v.integer(), v.minValue(1)),
  keepId: v.pipe(v.number(), v.integer(), v.minValue(1)),
  dryRun: v.optional(v.boolean(), true),
})

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event)
  const body = await readBody$(event, Body)
  const db = await useDb()

  return db.transaction(async (tx) => {
    const load = async (id: number): Promise<(FoldEntry & { formVocalized: string | null, dialectSlug: string }) | null> => {
      const e = await tx.query.entries.findFirst({ where: eq(schema.entries.id, id), with: { dialect: true, links: true } })
      if (!e) return null
      return {
        id: e.id, dialectId: e.dialectId, dialectSlug: e.dialect.slug, form: e.form, formVocalized: e.formVocalized, status: e.status,
        pronunciation: e.pronunciation, meaning: e.meaning, notes: e.notes, spellings: await spellingsOf(tx, e.id),
        links: e.links.map(l => ({ id: l.id, wordId: l.wordId, status: l.status, needsReview: l.needsReview })),
      }
    }
    const absorb = await load(body.absorbId)
    const keep = await load(body.keepId)
    const examples = absorb ? await tx.select({ id: schema.examples.id, status: schema.examples.status }).from(schema.examples).where(eq(schema.examples.entryId, absorb.id)) : []
    const plan = planFold({ absorb, keep, examples })
    if ('refuse' in plan) throw createError({ statusCode: 409, statusMessage: FOLD_REFUSAL_LABELS[plan.refuse] })

    const report = {
      absorb: { id: absorb!.id, form: absorb!.form },
      keep: { id: keep!.id, form: keep!.form },
      moved: plan.move.length, retired: plan.retire.length, checked: plan.check.length, examples: plan.examples.length,
      spellings: plan.spellings, dropped: plan.dropped, pronunciation: plan.pronunciation, left: plan.left,
    }
    if (body.dryRun) return report

    const now = new Date()
    const reason = `دمج «${absorb!.form}» في «${keep!.form}»`
    for (const id of plan.move) {
      await tx.update(schema.wordEntryLinks).set({ entryId: keep!.id, updatedAt: now }).where(eq(schema.wordEntryLinks.id, id))
      await recordRevision(tx, 'link', id, { entryId: keep!.id }, staff.id, reason)
    }
    for (const { linkId } of plan.retire) {
      await tx.update(schema.wordEntryLinks).set({ status: 'deleted', updatedAt: now }).where(eq(schema.wordEntryLinks.id, linkId))
      await recordRevision(tx, 'link', linkId, { status: 'deleted' }, staff.id, reason)
    }
    for (const id of plan.check) await confirmDraft(tx, id, staff.id, `${reason}: السطر المدموج كان مؤكَّداً`)
    if (plan.examples.length) {
      await tx.update(schema.examples).set({ entryId: keep!.id, updatedAt: now }).where(inArray(schema.examples.id, plan.examples))
      for (const id of plan.examples) await recordRevision(tx, 'example', id, { entryId: keep!.id }, staff.id, reason)
    }

    const stored = await replaceSpellings(tx, keep!.id, keep!.form, plan.spellings)
    const [updated] = await tx.update(schema.entries).set({ ...(plan.pronunciation ? { pronunciation: plan.pronunciation } : {}), updatedAt: now })
      .where(eq(schema.entries.id, keep!.id)).returning()
    await recordRevision(tx, 'entry', keep!.id, {
      dialect: keep!.dialectSlug, form: updated!.form, formVocalized: updated!.formVocalized, pronunciation: updated!.pronunciation,
      spellings: stored, meaning: updated!.meaning, notes: updated!.notes,
    }, staff.id, reason)

    await tx.update(schema.entries).set({ status: 'deleted', updatedAt: now }).where(eq(schema.entries.id, absorb!.id))
    await recordRevision(tx, 'entry', absorb!.id, { status: 'deleted', foldedInto: keep!.id }, staff.id, reason)
    await logModeration(tx, staff.id, 'fold', 'entry', keep!.id,
      `${reason} (${absorb!.dialectSlug}): ${plan.move.length} سطر نُقل، ${plan.retire.length} سطر حُذف، ${plan.examples.length} مثال نُقل`)
    return report
  })
})
