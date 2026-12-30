import { eq } from 'drizzle-orm'
import { useDb, schema } from '../db'
import { entryCounts, topPairs } from '../utils/dialects'
import { encodePath } from 'ufo'
import { MIN_ENTRIES } from '../../shared/config/rules'

/**
 * The sitemap: the pages that describe the site as a whole, which are the
 * static pages, the dialects and the top comparison pairs. Cached for an
 * hour, since crawlers fetch it often.
 *
 * Word pages, form pages and past daily puzzles are not listed (#71). There
 * were over 12,000 of them, and Google crawls a young site with few links only
 * a little; it spent that on thousands of short, similar pages. They stay
 * online and indexable: crawlers reach them through links, and IndexNow still
 * announces each one that changes (server/utils/indexnow.ts).
 */
const STATIC = ['/', '/dialects', '/divergent', '/about', '/terms', '/privacy', '/contact', '/games', '/daily', '/which-dialect', '/check', '/data', '/api', '/spelling', '/pronunciation']

export default defineEventHandler(async (event) => {
  const site = useRuntimeConfig().public.siteUrl.replace(/\/$/, '')
  const db = await useDb()
  const dialects = await db.select({ id: schema.dialects.id, slug: schema.dialects.slug, parentId: schema.dialects.parentId })
    .from(schema.dialects).where(eq(schema.dialects.active, 1))

  // A sub-dialect with nothing in it has an empty page; crawlers are not sent to it.
  // Only pairs with enough in common are listed; the thin ones ask not to be
  // indexed (see app/pages/d/[slug]/vs/[b].vue), so they must not appear here.
  const pairs = await topPairs(db, 40)
  const filled = await entryCounts(db)
  const listed = dialects.filter(d => d.parentId === null || (filled.get(d.id) ?? 0) >= MIN_ENTRIES)

  // The protocol wants <loc> percent-encoded, and it is what Search Console
  // shows as the page's address anyway: one spelling everywhere, so the raw
  // and the encoded form of an Arabic path are never read as two pages.
  const url = (loc: string, priority: string) =>
    `<url><loc>${site}${encodePath(loc)}</loc><priority>${priority}</priority></url>`

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...STATIC.map(p => url(p, p === '/' ? '1.0' : '0.7')),
    ...listed.map(d => url(`/d/${d.slug}`, '0.8')),
    ...pairs.map((p: { a: { slug: string }, b: { slug: string } }) => url(`/d/${p.a.slug}/vs/${p.b.slug}`, '0.5')),
    '</urlset>',
  ].join('\n')

  setHeader(event, 'content-type', 'application/xml; charset=utf-8')
  setHeader(event, 'cache-control', 'public, max-age=3600')
  return body
})
