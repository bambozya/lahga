import { and, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm'
import { useDb, schema } from '../../db'
import { formKey } from '../../../shared/utils/arabic'
import type { Claim } from '../../../shared/utils/claims'
import type { LineSource } from '../../utils/claims'
import { FORM_PAGE_OTHERS, FORM_PAGE_PHRASES, RATE_LIMITS } from '../../../shared/config/rules'

/**
 * A dialect form's own page (server/utils/forms.ts): every meaning the
 * spelling has, who says it, how the other dialects say the same thing, and
 * the phrases that use it. Reached by any spelling that shares its key; the
 * page redirects to the canonical `slug` this returns.
 */
export default defineEventHandler(async (event) => {
  const param = getRouterParam(event, 'slug', { decode: true })!
  const key = formKey(param.replace(/-/g, ' '))
  if (!key || key.length > 100) throw createError({ statusCode: 404, statusMessage: 'الكلمة غير موجودة' })
  // Generous: nine thousand of these pages are new to the crawlers at once, and
  // a first visit is uncached (the page's own SSR fetch spends the same bucket).
  assertRateLimit(`forms:${clientIp(event)}`, RATE_LIMITS.forms)
  const db = await useDb()

  // By the form itself, or by any other spelling listed under it (هاد → هدا):
  // the page is then the main form's, and the request redirects to its slug.
  const viaSpelling = db.select({ id: schema.entrySpellings.entryId }).from(schema.entrySpellings)
    .where(sql`${formKeySql(schema.entrySpellings.formNormalized)} = ${key}`)
  const matched = await db.select({ id: schema.entries.id }).from(schema.entries)
    .where(and(eq(schema.entries.status, 'active'), or(sql`${formKeySql(schema.entries.formNormalized)} = ${key}`, sql`${schema.entries.id} in ${viaSpelling}`)))
  if (!matched.length) throw createError({ statusCode: 404, statusMessage: 'الكلمة غير موجودة' })
  const matchedIds = new Set(matched.map(m => m.id))

  const rows = await db.query.entries.findMany({
    where: inArray(schema.entries.id, matched.map(m => m.id)),
    with: { dialect: { with: { parent: true } }, examples: true, spellings: true, links: { with: { word: true } } },
  })

  // One sense per MSA word the spelling links to, each with the dialects that
  // use it in that sense. A form in two words (عيش: خبز and أرز) is two senses.
  type Sense = {
    word: { id: number, slug: string | null, headword: string, definition: string | null, kind: string }
    draft: boolean
    entries: {
      id: number, form: string, formVocalized: string | null, pronunciation: string | null, spellings: string[], meaning: string | null, notes: string | null, draft: boolean, rank: number, score: number
      claim: Claim, source: LineSource | null
      dialect: { slug: string, nameAr: string, top: boolean }
      examples: { id: number, text: string, gloss: string | null }[]
    }[]
  }
  const senses = new Map<number, Sense>()
  // The status and source of each line (#57).
  const lines = await linesFor(db, rows.flatMap(e => e.links.filter(l => l.status === 'active' && l.word.status === 'active')))
  for (const e of rows) {
    for (const l of e.links) {
      if (l.status !== 'active' || l.word.status !== 'active') continue
      const s = senses.get(l.word.id) ?? senses.set(l.word.id, {
        word: { id: l.word.id, slug: l.word.slug, headword: l.word.headword, definition: l.word.definition, kind: l.word.kind },
        draft: true,
        entries: [],
      }).get(l.word.id)!
      if (!l.needsReview) s.draft = false
      s.entries.push({
        id: e.id, form: e.form, formVocalized: e.formVocalized, pronunciation: e.pronunciation, spellings: e.spellings.map(s => s.form), meaning: e.meaning, notes: e.notes, draft: l.needsReview,
        claim: claimOf(lines.get(l.id)!), source: lines.get(l.id)!.source,
        rank: wilson(e.upvotes, e.downvotes), score: e.score,
        // A region (مصري) is named before a city inside it (قاهري).
        dialect: { slug: e.dialect.slug, nameAr: e.dialect.nameAr, top: e.dialect.parentId === null },
        examples: e.examples.filter(x => x.status === 'active').sort((a, b) => b.score - a.score)
          .map(x => ({ id: x.id, text: x.text, gloss: x.gloss })),
      })
    }
  }
  if (!senses.size) throw createError({ statusCode: 404, statusMessage: 'الكلمة غير موجودة' })

  // Checked senses first, then the best-supported.
  const ordered = [...senses.values()]
    .map(s => ({ ...s, entries: s.entries.sort((a, b) => Number(a.draft) - Number(b.draft) || b.rank - a.rank) }))
    .sort((a, b) => Number(a.draft) - Number(b.draft) || (b.entries[0]?.rank ?? 0) - (a.entries[0]?.rank ?? 0))
  const wordIds = ordered.map(s => s.word.id)

  // The same meaning in the other dialects: every other spelling linked to
  // the same MSA words, each once with everyone who says it.
  const siblings = await db.query.wordEntryLinks.findMany({
    where: and(inArray(schema.wordEntryLinks.wordId, wordIds), eq(schema.wordEntryLinks.status, 'active')),
    with: { entry: { with: { dialect: true } } },
  })
  const others = new Map<number, Map<string, { form: string, formVocalized: string | null, dialects: string[], draft: boolean, rank: number }>>()
  for (const l of siblings) {
    if (l.entry.status !== 'active') continue
    const k = formKey(l.entry.form)
    // Not the page's own entries, whichever spelling the request came in by.
    if (k === key || matchedIds.has(l.entry.id)) continue
    const forWord = others.get(l.wordId) ?? others.set(l.wordId, new Map()).get(l.wordId)!
    const o = forWord.get(k) ?? forWord.set(k, { form: l.entry.form, formVocalized: null, dialects: [], draft: true, rank: 0 }).get(k)!
    o.formVocalized ??= l.entry.formVocalized
    if (!o.dialects.includes(l.entry.dialect.nameAr)) o.dialects.push(l.entry.dialect.nameAr)
    if (!l.needsReview) o.draft = false
    o.rank = Math.max(o.rank, wilson(l.entry.upvotes, l.entry.downvotes))
  }

  // Phrases that use the spelling as a whole word: «لحد دلوقتي»، «دلوقتي حالاً».
  // The trigram index narrows it; the token check keeps «بس» out of «بسكوت».
  const tokens = key.split(' ')
  const within = (k: string) => {
    const t = k.split(' ')
    return t.length > tokens.length && t.some((_, i) => tokens.every((w, j) => t[i + j] === w))
  }
  const near = await db.query.entries.findMany({
    where: and(eq(schema.entries.status, 'active'), ilike(schema.entries.formNormalized, `%${key.replace(/[\\%_]/g, c => `\\${c}`)}%`)),
    orderBy: desc(schema.entries.score),
    limit: 200,
    with: { dialect: true, links: { with: { word: true } } },
  })
  const phrases = new Map<string, { form: string, formVocalized: string | null, dialects: string[], headword: string, wordSlug: string | null, draft: boolean }>()
  for (const e of near) {
    const k = formKey(e.form)
    const live = e.links.filter(l => l.status === 'active' && l.word.status === 'active')
    const link = live.find(l => !l.needsReview) ?? live[0]
    if (!link || !within(k)) continue
    const p = phrases.get(k) ?? phrases.set(k, { form: e.form, formVocalized: null, dialects: [], headword: link.word.headword, wordSlug: link.word.slug, draft: true }).get(k)!
    p.formVocalized ??= e.formVocalized
    if (!p.dialects.includes(e.dialect.nameAr)) p.dialects.push(e.dialect.nameAr)
    if (!link.needsReview) p.draft = false
  }

  // Counted per link, as the sitemap counts them (indexableForms), so the
  // address listed there is the one this page settles on.
  const all = ordered.flatMap(s => s.entries)
  const form = canonicalForm(all)
  return {
    form,
    // The title with its harakat, from the first entry of that spelling to carry them.
    formVocalized: all.find(e => e.form === form && e.formVocalized)?.formVocalized ?? null,
    slug: formSlug(form),
    indexable: isIndexable(key, ordered.map(s => s.word.headword)),
    senses: ordered.map(s => ({
      ...s,
      others: [...(others.get(s.word.id)?.values() ?? [])]
        .sort((a, b) => Number(a.draft) - Number(b.draft) || b.rank - a.rank)
        .slice(0, FORM_PAGE_OTHERS)
        .map(({ rank, ...o }) => o),
      entries: s.entries.map(({ rank, score, ...e }) => e),
    })),
    phrases: [...phrases.values()].sort((a, b) => Number(a.draft) - Number(b.draft)).slice(0, FORM_PAGE_PHRASES),
  }
})
