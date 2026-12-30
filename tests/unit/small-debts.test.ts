import { describe, expect, it } from 'vitest'
import { sameSecret } from '../../server/utils/secrets'
import { sessionOutdated } from '../../server/utils/sessionAge'

describe('sameSecret (#12: the import token, compared in constant time)', () => {
  it('accepts the same secret and refuses any other', () => {
    const token = 'Bearer 0123456789abcdef0123456789abcdef'
    expect(sameSecret(token, token)).toBe(true)
    expect(sameSecret('Bearer 0123456789abcdef0123456789abcdeX', token)).toBe(false)
    expect(sameSecret('', token)).toBe(false)
    expect(sameSecret(`${token}0`, token)).toBe(false)
  })
})

describe('sessionOutdated (#12: a password change ends the other sessions)', () => {
  const changed = new Date('2026-12-30T12:00:00Z')
  it('keeps every session of an account whose password never changed', () => {
    expect(sessionOutdated(0, null)).toBe(false)
    expect(sessionOutdated(undefined, undefined)).toBe(false)
  })
  it('ends a session that logged in before the change, and keeps one from after', () => {
    expect(sessionOutdated(changed.getTime() - 1, changed)).toBe(true)
    expect(sessionOutdated(changed.getTime(), changed)).toBe(false)
    expect(sessionOutdated(changed.getTime() + 60_000, changed)).toBe(false)
  })
  it('ends a cookie that carries no login time once the password has changed', () => {
    expect(sessionOutdated(undefined, changed)).toBe(true)
    expect(sessionOutdated('yesterday', changed)).toBe(true)
  })
})
