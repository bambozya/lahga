/**
 * Every change names its spec (#78). The rule the `spec` CI jobs apply, kept
 * pure so the tests can pin it; scripts/spec-check.ts does the GitHub lookups.
 *
 * - A pull request passes when its description names an open issue labelled
 *   `spec`: «Implements the spec in #N» (the PR template) or GitHub's closing
 *   words («Closes #N», «Fixes #N», «Resolves #N»). No exemptions, and a
 *   closed spec does not count: a follow-up gets a spec of its own.
 * - A push to main passes when one of its commits names an open spec, or
 *   names a merged pull request that named a spec. Merging with «Closes #N»
 *   closes the spec at that moment, so through a merged PR a closed spec
 *   counts: the PR already had to name an open one to pass its own check.
 */

export type Issue = { number: number, kind: 'issue', open: boolean, spec: boolean }
export type Missing = { number: number, kind: 'missing' }
export type Pull = { number: number, kind: 'pr', merged: boolean, names: (Issue | Missing)[] }
export type Found = Issue | Missing | Pull

export type Verdict = { ok: boolean, spec: number | null, reasons: string[] }

/** At most this many numbers are looked up, so a long body cannot flood the API. */
export const MAX_REFS = 20

const uniq = (ns: number[]) => [...new Set(ns)].slice(0, MAX_REFS)

const PR_REF = /\b(?:implements\s+the\s+spec\s+in|close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d+)\b/gi

/** The spec numbers a pull request description names. */
export function prRefs(body: string | null | undefined): number[] {
  if (!body) return []
  // HTML comments are instructions in a template, not references.
  const text = body.replace(/<!--[\s\S]*?-->/g, '')
  return uniq([...text.matchAll(PR_REF)].map(m => Number(m[1])))
}

const ANY_REF = /(?<![\w/&#])#(\d+)\b/g

/**
 * Every #N in a commit message. A merge commit («Merge pull request #79 …»)
 * or a squash commit («… (#79)») names its PR this way.
 */
export function commitRefs(message: string): number[] {
  return uniq([...message.matchAll(ANY_REF)].map(m => Number(m[1])))
}

const GUIDE = 'See CONTRIBUTING.md: every change starts as a spec.'

function why(f: Found, mode: 'pr' | 'push'): string {
  if (f.kind === 'missing') return `#${f.number} does not exist.`
  if (f.kind === 'pr') {
    if (mode === 'pr') return `#${f.number} is a pull request, not a spec.`
    if (!f.merged) return `#${f.number} is a pull request that was not merged.`
    return `#${f.number} is a merged pull request that names no spec.`
  }
  if (!f.spec) return `#${f.number} is an issue without the \`spec\` label.`
  return `#${f.number} is a closed spec. A follow-up needs an open spec of its own.`
}

export function judge(mode: 'pr' | 'push', found: Found[]): Verdict {
  for (const f of found) {
    if (f.kind === 'issue' && f.open && f.spec) return { ok: true, spec: f.number, reasons: [] }
    if (mode === 'push' && f.kind === 'pr' && f.merged) {
      const named = f.names.find(n => n.kind === 'issue' && n.spec)
      if (named) return { ok: true, spec: named.number, reasons: [] }
    }
  }
  const none = mode === 'pr'
    ? 'The description names no spec. Add «Implements the spec in #N», with N an open issue labelled `spec`.'
    : 'No commit in this push names an open spec (#N), or a merged pull request that names one.'
  const reasons = found.length ? found.map(f => why(f, mode)) : [none]
  return { ok: false, spec: null, reasons: [...reasons, GUIDE] }
}
