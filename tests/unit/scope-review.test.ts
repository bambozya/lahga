import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { judgeScope, scopeBoxes, type ScopeFacts } from '../../scripts/lib/scope-review'

const template = readFileSync('.github/pull_request_template.md', 'utf8')
const tickScope = (body: string) => {
  const at = body.indexOf('**Scope review.**')
  return body.slice(0, at) + body.slice(at).replace(/- \[ \]/g, '- [x]')
}

const facts = (over: Partial<ScopeFacts> = {}): ScopeFacts => ({
  body: tickScope(template),
  editor: 'maintainer',
  editorCanWrite: true,
  editedAt: '2027-01-03T10:05:00Z',
  pushedAt: '2027-01-03T10:00:00Z',
  ...over,
})

describe('scopeBoxes (#84)', () => {
  it('reads the template’s three boxes, all unticked', () => {
    const b = scopeBoxes(template)!
    expect(b.ticked).toEqual([])
    expect(b.unticked).toHaveLength(3)
    expect(b.unticked[0]).toMatch(/^Every changed file/)
  })

  it('reads only the «Scope review» section, not the criteria or checks above it', () => {
    const body = template.replace(/- \[ \]/, '- [x]') // the first box in the file is a criterion
    expect(scopeBoxes(body)!.ticked).toEqual([])
    expect(scopeBoxes(tickScope(template))!.ticked).toHaveLength(3)
  })

  it('stops at the next section and ignores boxes in comments', () => {
    const body = '**Scope review.**\n- [x] One\n<!-- - [ ] hidden -->\n- [X] Two\n\n**Notes.**\n- [ ] not a scope box'
    expect(scopeBoxes(body)).toEqual({ ticked: ['One', 'Two'], unticked: [] })
  })

  it('is null when the section, or its boxes, are missing', () => {
    expect(scopeBoxes('Implements the spec in #84')).toBeNull()
    expect(scopeBoxes('**Scope review.** Done, trust me.')).toBeNull()
    expect(scopeBoxes(null)).toBeNull()
  })
})

describe('judgeScope (#84)', () => {
  it('passes when every box is ticked by someone with write access after the push', () => {
    expect(judgeScope(facts())).toEqual({ ok: true, reasons: [] })
  })

  it('fails while boxes are unticked, and names them', () => {
    const v = judgeScope(facts({ body: template }))
    expect(v.ok).toBe(false)
    expect(v.reasons[0]).toMatch(/not ticked 3 of 3/)
    expect(v.reasons[0]).toContain('«Nothing falls under the spec')
    expect(v.reasons).toHaveLength(2) // the reason and the pointer to CONTRIBUTING.md
  })

  it('fails without the section, saying where to copy it from', () => {
    const v = judgeScope(facts({ body: 'Implements the spec in #84' }))
    expect(v.ok).toBe(false)
    expect(v.reasons[0]).toMatch(/no «Scope review» checklist.*pull_request_template\.md/)
  })

  it('does not count ticks from someone without write access', () => {
    const v = judgeScope(facts({ editor: 'outsider', editorCanWrite: false }))
    expect(v.ok).toBe(false)
    expect(v.reasons[0]).toMatch(/outsider, who has no write access/)
  })

  it('does not count ticks made before the latest push', () => {
    const v = judgeScope(facts({ editedAt: '2027-01-03T09:59:00Z' }))
    expect(v.ok).toBe(false)
    expect(v.reasons[0]).toMatch(/ticked before the latest push/)
    // Ticks made in the same second as the push don't count either.
    expect(judgeScope(facts({ editedAt: '2027-01-03T10:00:00Z' })).ok).toBe(false)
  })

  it('fails when the push can’t be dated', () => {
    expect(judgeScope(facts({ pushedAt: null })).reasons[0]).toMatch(/could not be found/)
  })

  it('lists every reason at once', () => {
    const v = judgeScope(facts({ editorCanWrite: false, editedAt: '2027-01-03T09:00:00Z' }))
    expect(v.reasons).toHaveLength(3)
  })
})
