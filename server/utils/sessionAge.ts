/**
 * Whether a session cookie predates the account's last password change (#12).
 * Sessions are sealed cookies with no list on the server, so the only way to
 * end the others is to stop honouring every cookie older than the change: a
 * password reset or a change in settings stamps `users.password_changed_at`,
 * and the device that made it gets a fresh `loggedInAt` and stays in.
 *
 * Pure, so tests/unit can load it; used by requireUser
 * (server/utils/session.ts) and by the session fetch the pages make
 * (server/plugins/session-age.ts).
 */
export function sessionOutdated(loggedInAt: unknown, passwordChangedAt: Date | null | undefined): boolean {
  if (!passwordChangedAt) return false
  // A cookie without the stamp cannot show it is newer than the change.
  return typeof loggedInAt !== 'number' || loggedInAt < passwordChangedAt.getTime()
}
