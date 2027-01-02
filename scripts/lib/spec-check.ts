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
 * - A spec labelled `docs-only` (the standing upkeep spec, #79) covers only
 *   `docs/**` and README.md. A change that names it passes only if every file
 *   it touches is in that scope. A spec that never closes could otherwise be
 *   named for anything. A change that also names an ordinary open spec is
 *   covered by that one.
 */

export type Issue = { number: number, kind: 'issue', open: boolean, spec: boolean, docsOnly?: boolean }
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

/** The files a `docs-only` spec may touch. */
export function inDocsScope(path: string): boolean {
  return path === 'README.md' || path.startsWith('docs/')
}

function outsideDocs(num: number, files: string[] | null): string | null {
  if (!files) return `#${num} is a docs-only spec, and the files this change touches could not be listed.`
  const out = files.filter(f => !inDocsScope(f))
  if (!out.length) return null
  const shown = out.slice(0, 5).join(', ') + (out.length > 5 ? ` and ${out.length - 5} more` : '')
  return `#${num} is a docs-only spec: it covers docs/** and README.md only, and this change also touches ${shown}. Name a spec for the rest.`
}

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

/**
 * `files` are the paths the change touches (for a pull request, its files;
 * for a push, its commits' files). They're needed only when a `docs-only`
 * spec is named; null means they couldn't be listed, which fails that case.
 */
export function judge(mode: 'pr' | 'push', found: Found[], files: string[] | null = null): Verdict {
  const open = found.filter((f): f is Issue => f.kind === 'issue' && f.open && f.spec)
  const plain = open.find(f => !f.docsOnly)
  if (plain) return { ok: true, spec: plain.number, reasons: [] }
  if (mode === 'push') {
    // A merged pull request already passed its own check, scope included.
    for (const f of found) {
      if (f.kind !== 'pr' || !f.merged) continue
      const named = f.names.find(n => n.kind === 'issue' && n.spec)
      if (named) return { ok: true, spec: named.number, reasons: [] }
    }
  }
  const scoped: string[] = []
  for (const f of open) {
    const problem = outsideDocs(f.number, files)
    if (!problem) return { ok: true, spec: f.number, reasons: [] }
    scoped.push(problem)
  }
  const none = mode === 'pr'
    ? 'The description names no spec. Add «Implements the spec in #N», with N an open issue labelled `spec`.'
    : 'No commit in this push names an open spec (#N), or a merged pull request that names one.'
  const others = found.filter(f => !open.includes(f as Issue)).map(f => why(f, mode))
  const reasons = found.length ? [...scoped, ...others] : [none]
  return { ok: false, spec: null, reasons: [...reasons, GUIDE] }
}
