import { purgePageCache } from '../utils/pageCache'
import { invalidateExport } from '../utils/exportData'
import { scheduleIndexNow } from '../utils/indexnow'

/**
 * Forgets the cached pages after anything that changes what they show.
 *
 * One hook rather than a call in each handler: every content route is covered,
 * including the ones added after this was written. Without it an entry an admin
 * hides stays on the word page for the rest of its stale window.
 *
 * Votes are deliberately not here. They only reorder forms within a page, they
 * are the most frequent write the site has, and clearing on each one would keep
 * the cache empty exactly when it is busy. Since #57 a vote can also change a
 * line's status (shared/utils/claims.ts); the page catches up when its cache
 * runs out. A staff confirmation is rare and does purge.
 *
 * The same moment is the right one for two more things (docs/DISCOVERY.md):
 * forgetting the built data export, and telling the search engines which
 * pages changed. Both are no-ops when nothing is configured or nothing is
 * cached.
 */
const CHANGES_CONTENT = /^\/api\/(words|entries|examples|links\/\d+\/confirm|admin\/(content|revisions|import|prune|tidy|retire-entries|merge-words|fold-entry|reset-slug|proposals|claim-marks|coda-apply|link-sources|review-marks))/

export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('afterResponse', (event) => {
    if (event.method === 'GET' || event.method === 'HEAD') return
    if (event.node.res.statusCode >= 400) return
    if (!CHANGES_CONTENT.test(event.path)) return
    purgePageCache().catch(() => {})
    invalidateExport()
    scheduleIndexNow()
  })
})
