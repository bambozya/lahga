import * as v from 'valibot'

/**
 * Where a line came from (#55, R1.1 in docs/REFERENCE.md). One row of the
 * `sources` table per source; every link (word_entry_links) made from now on
 * points at one. This module holds the rules both sides need: the importer
 * on the server, the import script, and the converters that write seed files.
 */

export const SOURCE_KINDS = ['dictionary', 'wiki', 'model', 'contributor', 'unknown'] as const
export type SourceKind = typeof SOURCE_KINDS[number]

/** A source as a seed file defines it, and as the `sources` table stores it. */
export type SourceSpec = {
  slug: string
  kind: SourceKind
  name: string
  url?: string
  licence?: string
  model?: string
  draftedOn?: string
}

/** The one row every link made on the site points at; `created_by` names the account. */
export const CONTRIBUTOR_SOURCE = { slug: 'contributors', kind: 'contributor', name: 'مساهمو لهجة' } as const satisfies SourceSpec

/**
 * For a link nobody can trace (#56): made by the importer, yet in no seed
 * file. Only the source backfill files links here; seed files may not.
 */
export const UNKNOWN_SOURCE = { slug: 'unknown', kind: 'unknown', name: 'مصدر غير معروف' } as const satisfies SourceSpec

/**
 * What a reader sees for any language model's lines (decided 2026-12-27, #56):
 * the same plain label for every model. Which model it was stays in the
 * `model` column, for anyone who downloads the data.
 */
export const AI_NAME = 'ذكاء اصطناعي'

/** The open lexicons the seed content was converted from (docs/seed/SOURCES.md). */
export const KNOWN_SOURCES = {
  maknuune: {
    slug: 'maknuune', kind: 'dictionary', name: 'معجم مكنونة للعربية الفلسطينية',
    url: 'https://sites.google.com/nyu.edu/palestine-lexicon', licence: 'CC BY-SA 4.0',
  },
  peaceCorpsJordan: {
    slug: 'peace-corps-jordan', kind: 'dictionary', name: 'دروس العربية الأردنية لهيئة السلام',
    url: 'https://files.peacecorps.gov/uploads/wws/lesson-plans/files/JO_Arabic_Language_Lessons.pdf', licence: 'public domain',
  },
  wiktionary: {
    slug: 'wiktionary', kind: 'wiki', name: 'ويكاموس، عبر kaikki.org',
    url: 'https://kaikki.org/dictionary/', licence: 'CC BY-SA',
  },
} as const satisfies Record<string, SourceSpec>

/**
 * What the status label calls a lexicon: «موثّقة: ويكاموس» (#58, decision 16).
 * The full name stays in the panel under it. A source not listed here is
 * called by its full name.
 */
export const SHORT_NAMES: Record<string, string> = {
  [KNOWN_SOURCES.maknuune.slug]: 'مكنونة',
  [KNOWN_SOURCES.wiktionary.slug]: 'ويكاموس',
  [KNOWN_SOURCES.peaceCorpsJordan.slug]: 'هيئة السلام',
}
export const shortName = (s: { slug: string, name: string }) => SHORT_NAMES[s.slug] ?? s.name

/** The months as the site writes them: a model's drafting month, a citation's access date. */
export const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول']
const arabicDigits = (s: string) => s.replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!)

/**
 * A language model's drafts from one month: slug `claude-2026-09`, shown as
 * «ذكاء اصطناعي، أيلول ٢٠٢٦» (AI_NAME). A month, not a day, so every file
 * drafted with the same model that month shares one row and one label.
 */
export function modelSource(model: string, date: Date | string = new Date()): SourceSpec {
  const month = (typeof date === 'string' ? date : date.toISOString()).slice(0, 7)
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error(`not a date: ${date}`)
  const name = model.trim()
  const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${month}`
  if (!/^[a-z]/.test(slug)) throw new Error(`a model name needs Latin letters for its slug: ${model}`)
  const [year, m] = month.split('-')
  return { slug, kind: 'model', name: `${AI_NAME}، ${MONTHS[Number(m) - 1]} ${arabicDigits(year!)}`, model: name, draftedOn: month }
}

/** Left out, or a non-empty string that passes `check`. */
const optional = (check: v.GenericSchema<string, string>) => v.optional(v.pipe(v.string(), v.trim(), v.nonEmpty('حقل المصدر فارغ؛ احذفه أو املأه'), check))

/**
 * The `source` key at the top of a seed file. Either the slug of a source the
 * site already has (`"maknuune"`), or the full definition, which the importer
 * adds the first time it sees it. Contributors and «unknown» are not for seed
 * files: the site files its own links, and a new import that cannot say where
 * its lines came from is the thing R1 exists to stop.
 */
export const SourceSlug = v.pipe(v.string('المصدر نص أو كائن'), v.trim(), v.regex(/^[a-z0-9][a-z0-9-]{1,59}$/, 'معرّف المصدر حروف لاتينية صغيرة وأرقام وشرطات (٢ إلى ٦٠)'))
export const SourceDefinition = v.pipe(
  v.object({
    slug: SourceSlug,
    kind: v.picklist(['dictionary', 'wiki', 'model'], 'نوع المصدر: dictionary أو wiki أو model'),
    name: v.pipe(v.string('اسم المصدر مطلوب'), v.trim(), v.minLength(2, 'اسم المصدر مطلوب'), v.maxLength(120, 'اسم المصدر طويل جداً')),
    url: optional(v.pipe(v.string(), v.url('رابط المصدر غير صالح'), v.regex(/^https?:\/\//, 'رابط المصدر يبدأ بـ http'))),
    licence: optional(v.pipe(v.string(), v.maxLength(60, 'الترخيص طويل جداً'))),
    model: optional(v.pipe(v.string(), v.maxLength(60, 'اسم النموذج طويل جداً'))),
    draftedOn: optional(v.pipe(v.string(), v.regex(/^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/, 'تاريخ المسودة بصيغة YYYY-MM أو YYYY-MM-DD'))),
  }),
  v.check(s => s.kind !== 'model' || !!s.model, 'مصدر من نوع model يحتاج إلى اسم النموذج (model)'),
  v.check(s => s.kind === 'model' || !!s.licence, 'المعجم أو الموسوعة يحتاج إلى ترخيص (licence)'),
)
export const SeedSource = v.union([SourceSlug, SourceDefinition], 'كل ملف استيراد يحتاج إلى مفتاح source: معرّف مصدر موجود أو تعريف كامل له')
export type SeedSource = v.InferOutput<typeof SeedSource>

/** Why a file with no `source` is refused, wherever that is noticed. */
export const NO_SOURCE = 'الملف بلا مصدر: أضف مفتاح source في أعلاه يقول من أين جاءت كلماته (docs/seed/FORMAT.md)'

/** Reads the `source` of a seed file, or says why it cannot be imported. */
export function seedSource(file: unknown): { ok: true, source: SeedSource } | { ok: false, message: string } {
  if (!file || typeof file !== 'object' || Array.isArray(file) || !('source' in file) || (file as { source: unknown }).source == null) {
    return { ok: false, message: NO_SOURCE }
  }
  const parsed = v.safeParse(SeedSource, (file as { source: unknown }).source)
  return parsed.success ? { ok: true, source: parsed.output } : { ok: false, message: parsed.issues[0]?.message || 'مصدر غير صالح' }
}

/** The fields where a definition differs from the row already stored under its slug. */
export function sourceDifferences(a: SourceSpec, b: Partial<Record<keyof SourceSpec, string | null | undefined>>): (keyof SourceSpec)[] {
  const keys: (keyof SourceSpec)[] = ['kind', 'name', 'url', 'licence', 'model', 'draftedOn']
  return keys.filter(k => (a[k] ?? null) !== (b[k] ?? null))
}
