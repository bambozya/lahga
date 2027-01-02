/**
 * The «Scope review» ticks are checked before a merge (#84). The PR template
 * ends with a «Scope review» checklist (#80) that the maintainer ticks after
 * reading the diff beside the spec. The `scope-review` check fails until it
 * is ticked, by the right person, after the latest push. Kept pure so the
 * tests can pin it; scripts/scope-review.ts does the GitHub lookups.
 *
 * - Every box in the section must be ticked, and a PR without the section
 *   fails: it comes from the template, and Dependabot's PRs get it by hand.
 * - The ticks count only if the last edit to the description was made by
 *   someone with write access. Anyone who can edit a description can tick
 *   its boxes, the author of an outside PR included.
 * - They count only if that edit came after the latest push. A push's time
 *   is when GitHub started the first `spec` run for the head commit, not the
 *   commit's own date, which whoever makes it can backdate. So ticks made
 *   when a PR is opened, or before a new commit, don't count.
 */

export type Boxes = { ticked: string[], unticked: string[] }

export type ScopeFacts = {
  body: string | null | undefined
  /** Who made the last edit to the description, or the author if none. */
  editor: string | null
  /** That person has admin, maintain or write permission on the repository. */
  editorCanWrite: boolean
  /** When that edit was made, or when the PR was opened if never edited. */
  editedAt: string
  /** When the head commit's first `spec` run started; null if unknown. */
  pushedAt: string | null
}

export type ScopeVerdict = { ok: boolean, reasons: string[] }

const HEADING = /^\*\*Scope review\.\*\*/
/** The next bold section lead («**Departures from the spec.**»), or a markdown heading. */
const NEXT = /^(\*\*[^*]+\.\*\*|#{1,6}\s)/
const BOX = /^\s*[-*]\s+\[([ xX])\]\s+(.*\S)\s*$/

/** The boxes of the «Scope review» section, or null if it has none. */
export function scopeBoxes(body: string | null | undefined): Boxes | null {
  if (!body) return null
  const lines = body.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)
  const start = lines.findIndex(l => HEADING.test(l.trim()))
  if (start < 0) return null
  const boxes: Boxes = { ticked: [], unticked: [] }
  for (const line of lines.slice(start + 1)) {
    if (NEXT.test(line.trim())) break
    const m = line.match(BOX)
    if (m) (m[1] === ' ' ? boxes.unticked : boxes.ticked).push(m[2])
  }
  return boxes.ticked.length + boxes.unticked.length ? boxes : null
}

export const WRITE_PERMISSIONS = ['admin', 'maintain', 'write']

const SEE = 'See CONTRIBUTING.md, «The spec review».'

export function judgeScope(f: ScopeFacts): ScopeVerdict {
  const boxes = scopeBoxes(f.body)
  if (!boxes) {
    return { ok: false, reasons: ['The description has no «Scope review» checklist. Copy it from the end of the PR template (.github/pull_request_template.md).', SEE] }
  }
  if (boxes.unticked.length) {
    // Who ticked, and when, only matters once every box is ticked.
    return { ok: false, reasons: [`The maintainer has not ticked ${boxes.unticked.length} of ${boxes.unticked.length + boxes.ticked.length} «Scope review» boxes yet: ${boxes.unticked.map(b => `«${b}»`).join(', ')}. Tick them after reading the diff beside the spec.`, SEE] }
  }
  const reasons: string[] = []
  if (!f.editorCanWrite) {
    reasons.push(`The last edit to the description was made by ${f.editor ?? 'an unknown user'}, who has no write access, so its ticks don't count. The maintainer ticks the boxes.`)
  }
  if (f.pushedAt === null) {
    reasons.push('The time of the latest push could not be found, so the ticks can\'t be dated. Rerun the check.')
  } else if (Date.parse(f.editedAt) <= Date.parse(f.pushedAt)) {
    reasons.push(`The boxes were ticked before the latest push (description edited ${f.editedAt}, pushed ${f.pushedAt}). After reading the new commits, edit the description again: tick the boxes, or untick and retick one.`)
  }
  return reasons.length ? { ok: false, reasons: [...reasons, SEE] } : { ok: true, reasons: [] }
}
