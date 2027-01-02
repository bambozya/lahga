import { describe, expect, it } from 'vitest'
import { commitRefs, inDocsScope, judge, MAX_REFS, prRefs, type Found } from '../../scripts/lib/spec-check'

const spec = (number: number, open = true): Found => ({ number, kind: 'issue', open, spec: true })
const docs = (number: number, open = true): Found => ({ number, kind: 'issue', open, spec: true, docsOnly: true })
const plain = (number: number): Found => ({ number, kind: 'issue', open: true, spec: false })
const missing = (number: number): Found => ({ number, kind: 'missing' })
const pull = (number: number, merged: boolean, names: Found[] = []): Found =>
  ({ number, kind: 'pr', merged, names: names as any })

describe('prRefs (#78)', () => {
  it('reads the template line', () => {
    expect(prRefs('Implements the spec in #78\n\n**Acceptance criteria.**')).toEqual([78])
  })

  it('reads GitHub’s closing words, in any case', () => {
    expect(prRefs('Closes #63. Prepared and tested.')).toEqual([63])
    expect(prRefs('fixes #12, resolves #13 and Closed: #14')).toEqual([12, 13, 14])
  })

  it('ignores the empty template, comments and loose mentions', () => {
    expect(prRefs('Implements the spec in #\n')).toEqual([])
    expect(prRefs('<!-- Implements the spec in #5 -->')).toEqual([])
    expect(prRefs('Related to #12, see also #13.')).toEqual([])
    expect(prRefs(null)).toEqual([])
  })

  it('looks up at most MAX_REFS numbers', () => {
    const body = Array.from({ length: 30 }, (_, i) => `Closes #${i + 1}`).join('\n')
    expect(prRefs(body)).toHaveLength(MAX_REFS)
  })
})

describe('commitRefs (#78)', () => {
  it('finds a spec, a merge commit and a squash commit', () => {
    expect(commitRefs('fix(search): fold ڨ (#60)')).toEqual([60])
    expect(commitRefs('Merge pull request #79 from someone/branch')).toEqual([79])
    expect(commitRefs('feat: the spec check, #78 and #78 again')).toEqual([78])
  })

  it('leaves URLs, anchors and words alone', () => {
    expect(commitRefs('see lahga.fyi/about#status and C# and &#1234;')).toEqual([])
    expect(commitRefs('feat(roadmap): update completion status')).toEqual([])
  })
})

describe('judge on a pull request (#78)', () => {
  it('passes an open spec', () => {
    expect(judge('pr', [spec(78)])).toEqual({ ok: true, spec: 78, reasons: [] })
  })

  it('fails with no reference, and points to CONTRIBUTING.md', () => {
    const v = judge('pr', [])
    expect(v.ok).toBe(false)
    expect(v.reasons[0]).toMatch(/names no spec/)
    expect(v.reasons.at(-1)).toMatch(/CONTRIBUTING\.md/)
  })

  it('fails a closed spec, an unlabelled issue, a PR and a missing number', () => {
    for (const f of [spec(63, false), plain(12), pull(68, true, [spec(63)]), missing(999)]) {
      expect(judge('pr', [f]).ok).toBe(false)
    }
    expect(judge('pr', [spec(63, false)]).reasons[0]).toMatch(/closed spec/)
    expect(judge('pr', [pull(68, true)]).reasons[0]).toMatch(/pull request, not a spec/)
  })

  it('passes when one of several is an open spec', () => {
    expect(judge('pr', [plain(12), spec(78)]).spec).toBe(78)
  })
})

describe('judge on a push to main (#78)', () => {
  it('passes a commit naming an open spec', () => {
    expect(judge('push', [spec(78)]).ok).toBe(true)
  })

  it('passes a merged PR whose spec its merge just closed', () => {
    expect(judge('push', [pull(79, true, [spec(78, false)])])).toEqual({ ok: true, spec: 78, reasons: [] })
  })

  it('fails a merged PR naming no spec, an unmerged PR, and nothing at all', () => {
    expect(judge('push', [pull(79, true, [plain(12)])]).reasons[0]).toMatch(/names no spec/)
    expect(judge('push', [pull(79, false, [spec(78)])]).reasons[0]).toMatch(/not merged/)
    expect(judge('push', []).reasons[0]).toMatch(/No commit in this push/)
  })

  it('still refuses a closed spec named directly', () => {
    expect(judge('push', [spec(63, false)]).ok).toBe(false)
  })
})

describe('a docs-only spec covers docs/** and README.md only (#79)', () => {
  it('knows the scope', () => {
    expect(inDocsScope('docs/ROADMAP.md')).toBe(true)
    expect(inDocsScope('README.md')).toBe(true)
    expect(inDocsScope('CONTRIBUTING.md')).toBe(false)
    expect(inDocsScope('app/docs/x.vue')).toBe(false)
    expect(inDocsScope('.github/pull_request_template.md')).toBe(false)
  })

  it('passes a change that stays in scope', () => {
    expect(judge('pr', [docs(79)], ['docs/ROADMAP.md', 'README.md']).spec).toBe(79)
    expect(judge('push', [docs(79)], ['docs/PLAN.md']).ok).toBe(true)
  })

  it('fails a change that leaves it, and names the files', () => {
    const v = judge('pr', [docs(79)], ['docs/ROADMAP.md', 'scripts/spec-check.ts'])
    expect(v.ok).toBe(false)
    expect(v.reasons[0]).toMatch(/docs-only spec.*scripts\/spec-check\.ts/)
  })

  it('fails when the files could not be listed', () => {
    expect(judge('pr', [docs(79)], null).reasons[0]).toMatch(/could not be listed/)
  })

  it('lets an ordinary open spec cover the rest', () => {
    expect(judge('pr', [docs(79), spec(78)], ['docs/ROADMAP.md', 'scripts/spec-check.ts']).spec).toBe(78)
  })

  it('still needs it open', () => {
    expect(judge('pr', [docs(79, false)], ['docs/ROADMAP.md']).ok).toBe(false)
  })
})
