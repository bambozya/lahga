import { createHash, timingSafeEqual } from 'node:crypto'

/**
 * Whether two secrets are equal, in a time that does not depend on where they
 * first differ (#12): `===` stops at the first wrong character, and the time
 * it takes tells a patient guesser how much of a token was right. Both sides
 * are hashed first, so their lengths are equal and the length leaks nothing
 * either. Used for the IMPORT_TOKEN bearer (server/utils/importer.ts).
 */
export function sameSecret(given: string, expected: string): boolean {
  const digest = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(digest(given), digest(expected))
}
