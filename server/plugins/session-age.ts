import { eq } from 'drizzle-orm'
import { useDb, schema } from '../db'
import { sessionOutdated } from '../utils/sessionAge'

/**
 * Refuses a session from before the account's last password change (#12) when
 * the page asks who is logged in (/api/_auth/session). requireUser already
 * refuses one on every action; this makes the page show it logged out too,
 * instead of offering buttons that answer 401. The session client treats the
 * error as «not logged in», and the cookie is cleared on the way.
 */
export default defineNitroPlugin(() => {
  sessionHooks.hook('fetch', async (session, event) => {
    const id = (session.user as { id?: number } | undefined)?.id
    if (!id) return
    const db = await useDb()
    const row = await db.query.users.findFirst({ where: eq(schema.users.id, id), columns: { passwordChangedAt: true } })
    if (row && sessionOutdated(session.loggedInAt, row.passwordChangedAt)) {
      await clearUserSession(event)
      throw createError({ statusCode: 401, statusMessage: 'يجب تسجيل الدخول' })
    }
  })
})
