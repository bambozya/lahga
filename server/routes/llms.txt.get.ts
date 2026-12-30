import { eq, isNull } from 'drizzle-orm'
import { useDb, schema } from '../db'
import { entryCounts } from '../utils/dialects'
import { loadExport } from '../utils/exportData'
import { MIN_ENTRIES } from '../../shared/config/rules'
import { LICENCE, lineCitation, pageCitation } from '../../shared/utils/cite'

/**
 * /llms.txt (https://llmstxt.org): a short, plain-text map of the site for
 * the crawlers that feed language models and answer engines, in the shape
 * they have agreed to look for. What the site is, how to cite it, where the
 * open data is, and one line per dialect. Built from the database so the
 * dialect list is never out of date. Same caching as the sitemap.
 */
export default defineEventHandler(async (event) => {
  const site = useRuntimeConfig().public.siteUrl.replace(/\/$/, '')
  const db = await useDb()
  const [groups, subs, filled, { meta }] = await Promise.all([
    db.query.dialects.findMany({ where: isNull(schema.dialects.parentId), orderBy: schema.dialects.sortOrder }),
    db.select({ id: schema.dialects.id, slug: schema.dialects.slug, nameAr: schema.dialects.nameAr, parentId: schema.dialects.parentId })
      .from(schema.dialects).where(eq(schema.dialects.active, 1)),
    entryCounts(db),
    loadExport(),
  ])
  const first = (t: string | null) => (t ?? '').split(/\n\s*\n/)[0]?.trim().replace(/\s+/g, ' ') ?? ''

  const lines = [
    '# لهجة (lahga.fyi)',
    '',
    '> معجم تشاركي للهجات العربية: كل صفحة معنى واحد عنوانه بالفصحى، وتحته الكلمات التي يُقال بها في اللهجات، كل كلمة منسوبة إلى لهجتها، مع ملاحظات وأمثلة. الفصحى لغة العناوين فقط، لا أصل تُقاس عليه اللهجات. Lahga is a crowd-sourced, concept-based dictionary of spoken Arabic dialects: one page per meaning, every dialect\'s word for it, with Modern Standard Arabic as the language of the headwords; every page answers "how is this said in each dialect?".',
    '',
    // Exact counts with their date: a number is what an answer engine quotes.
    `- الحجم: ${meta.words} معنى، ${meta.entries} شكلاً دارجاً، ${meta.examples} مثالاً، في ${meta.dialects_with_forms} لهجة (بتاريخ ${meta.generated.slice(0, 10)}). من الأشكال ${meta.needs_review} لم يتحقق منها متحدّث بعد.`,
    '- اللغة: العربية فقط. الروابط ثابتة: /w/<الكلمة> لصفحة كلمة، /f/<الشكل> لصفحة كلمة دارجة، /d/<اللهجة> لصفحة لهجة، /d/<أ>/vs/<ب> لمقارنة لهجتين.',
    `- الرخصة: المحتوى كله برخصة ${LICENCE} (https://creativecommons.org/licenses/by-sa/4.0/).`,
    // The same sentence the «المرجع» button gives (shared/utils/cite.ts), with its parts named.
    `- المرجع: لكل سطر عنوان ثابت ${site}/c/<id> يبقى إذا تغيّر عنوان الكلمة. يُذكر السطر هكذا: ${lineCitation({ url: `${site}/c/<id>`, form: '<الشكل>', dialect: '<اللهجة>', headword: '<الكلمة>', status: '<الحالة>' }, '<تاريخ الاطلاع>')} وتُذكر صفحة الكلمة هكذا: ${pageCitation({ url: `${site}/w/<الكلمة>`, headword: '<الكلمة>' }, '<تاريخ الاطلاع>')} وفي كل صفحة زر «المرجع» يعطي النص جاهزاً، ومعه BibTeX.`,
    '- الصفحات تحمل بيانات منظمة (schema.org DefinedTerm / DefinedTermSet) ووسم لغة BCP-47 لكل شكل (arz، apc، afb، ary…).',
    '- المحتوى من أناس يتكلمون هذه اللهجات ومن مصادر مفتوحة مذكورة في صفحة «عن الموقع». وبعض الأشكال صاغتها نماذج لغوية ولم يتحقق منها متحدّث بعد؛ هذه موسومة بذلك في صفحاتها، وبالحقل needs_review في ملفات البيانات، إلى أن يؤكدها من يتكلم اللهجة.',
    '',
    '## البيانات المفتوحة',
    '',
    `- [المعجم كاملاً (JSON)](${site}/data/lahga.json): كل الكلمات وأشكالها وأمثلتها، مع رابط المصدر لكل كلمة.`,
    `- [الأشكال (CSV)](${site}/data/entries.csv): سطر لكل شكل في لهجته.`,
    `- [عن البيانات](${site}/data): الحقول، والرخصة، وكيفية النسبة.`,
    '',
    '## اللهجات',
    '',
    ...groups.map((g) => {
      const children = subs.filter(s => s.parentId === g.id && (filled.get(s.id) ?? 0) >= MIN_ENTRIES)
      const desc = first(g.descriptionAr)
      const kids = children.length ? ` تتفرع إلى: ${children.map(c => `[${c.nameAr}](${site}/d/${c.slug})`).join('، ')}.` : ''
      return `- [${g.nameAr}](${site}/d/${g.slug})${desc ? `: ${desc}` : ''}${kids}`
    }),
    '',
    '## صفحات أخرى',
    '',
    `- [الكلمات التي تختلف عليها اللهجات أكثر](${site}/divergent)`,
    `- [عن الموقع](${site}/about): الفكرة، والمصادر، والرخصة.`,
    `- [شروط الاستخدام](${site}/terms)`,
    `- [خريطة الموقع](${site}/sitemap.xml)`,
    '',
  ]
  setHeader(event, 'content-type', 'text/markdown; charset=utf-8')
  setHeader(event, 'cache-control', 'public, max-age=3600')
  return lines.join('\n')
})
