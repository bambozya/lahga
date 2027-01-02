import { describe, expect, it } from 'vitest'
import { buildDiff, buildPrompt, clean, MARKER, parseReview, renderComment, REVIEW_SCHEMA, type ChangedFile } from '../../scripts/lib/spec-review'

const file = (filename: string, patch?: string, extra: Partial<ChangedFile> = {}): ChangedFile =>
  ({ filename, status: 'modified', additions: 1, deletions: 0, patch, ...extra })

const meta = { sha: 'abcdef1234567', model: 'claude-opus-5-6', specs: [80], omitted: [] }

describe('buildDiff (#80)', () => {
  it('keeps every patch that fits', () => {
    const d = buildDiff([file('a.ts', '+one'), file('b.ts', '+two')])
    expect(d.text).toContain('--- a.ts (modified, +1 −0)\n+one')
    expect(d.text).toContain('+two')
    expect(d.omitted).toEqual([])
  })

  it('names the files past the budget instead of dropping them silently', () => {
    const d = buildDiff([file('a.ts', 'x'.repeat(8)), file('b.ts', 'y'.repeat(8)), file('c.ts', 'z')], 10)
    expect(d.text).toContain('x'.repeat(8))
    expect(d.text).toContain('--- b.ts')
    expect(d.text).not.toContain('y'.repeat(8))
    expect(d.text).toContain('z')
    expect(d.omitted).toEqual(['b.ts'])
  })

  it('lists generated files and files without a patch by name', () => {
    const d = buildDiff([file('package-lock.json', '+huge'), file('public/logo.png'), file('new.ts', '+a', { previous_filename: 'old.ts', status: 'renamed' })])
    expect(d.text).toContain('--- package-lock.json')
    expect(d.text).not.toContain('+huge')
    expect(d.text).toContain('[no patch from GitHub')
    expect(d.text).toContain('--- old.ts → new.ts (renamed')
    expect(d.omitted).toEqual(['public/logo.png'])
  })
})

describe('buildPrompt (#80)', () => {
  it('puts the specs, the description and the diff in their own tags', () => {
    const p = buildPrompt({ number: 81, title: 'Say "hi"', body: 'Implements the spec in #80' }, [{ number: 80, title: 'Review', body: '## Spec' }], { text: '--- a.ts', omitted: ['b.png'] })
    expect(p).toMatch(/<spec number="80" title="Review">\n## Spec\n<\/spec>/)
    expect(p).toContain('<pull_request number="81" title="Say &quot;hi&quot;">')
    expect(p).toContain('<diff>\n--- a.ts\n</diff>')
    expect(p).toContain('b.png')
  })
})

describe('REVIEW_SCHEMA (#80)', () => {
  it('closes every object and requires every key, as structured outputs need', () => {
    const walk = (s: any): void => {
      if (s?.type === 'object') {
        expect(s.additionalProperties).toBe(false)
        expect([...s.required].sort()).toEqual(Object.keys(s.properties).sort())
        Object.values(s.properties).forEach(walk)
      }
      if (s?.type === 'array') walk(s.items)
    }
    walk(REVIEW_SCHEMA)
  })
})

describe('parseReview (#80)', () => {
  const good = {
    verdict: 'findings', summary: 'One extra change.',
    findings: [{ kind: 'scope_creep', spec: 80, file: 'app/x.vue', detail: 'Not in the spec.' }],
    criteria: [{ spec: 80, criterion: 'Comments on the PR', status: 'met', evidence: 'scripts/spec-review.ts' }],
  }

  it('accepts a reply in the schema', () => {
    expect(parseReview(good).findings[0].kind).toBe('scope_creep')
  })

  it('reads the verdict from the findings', () => {
    expect(parseReview({ ...good, verdict: 'within_scope' }).verdict).toBe('findings')
    expect(parseReview({ ...good, findings: [] }).verdict).toBe('within_scope')
  })

  it('rejects anything else', () => {
    expect(() => parseReview(null)).toThrow()
    expect(() => parseReview({ ...good, verdict: 'ok' })).toThrow()
    expect(() => parseReview({ ...good, findings: [{ ...good.findings[0], kind: 'style' }] })).toThrow()
    expect(() => parseReview({ ...good, criteria: [{ ...good.criteria[0], status: 'done' }] })).toThrow()
  })
})

describe('clean (#80)', () => {
  it('keeps model text from pinging people or closing issues', () => {
    expect(clean('ask @octocat')).toBe('ask @\u200boctocat')
    expect(clean('Closes #12')).toBe('Closes #\u200b12')
    expect(clean('see #12')).toBe('see #12')
  })

  it('keeps it on one line and inside its table cell', () => {
    expect(clean('a | b\nc')).toBe('a \\| b c')
    expect(clean(`<!-- x -->`)).not.toContain('<!--')
  })
})

describe('renderComment (#80)', () => {
  it('starts with the marker, so a rerun edits the same comment', () => {
    expect(renderComment({ verdict: 'within_scope', summary: 'Within #80.', findings: [], criteria: [] }, meta).startsWith(MARKER)).toBe(true)
  })

  it('says so, briefly, when the PR stays within its spec', () => {
    const c = renderComment({ verdict: 'within_scope', summary: 'Does what #80 asks.', findings: [], criteria: [] }, meta)
    expect(c).toContain('### Spec review: within scope')
    expect(c).toContain('Does what #80 asks.')
    expect(c).toContain('abcdef1')
    expect(c).toContain('never blocks a merge')
  })

  it('lists each finding with its file, and the criteria in a table', () => {
    const c = renderComment({
      verdict: 'findings', summary: 'Two things.',
      findings: [
        { kind: 'scope_creep', spec: 80, file: 'app/x.vue', detail: 'Not asked for.' },
        { kind: 'unlisted_departure', spec: null, file: null, detail: 'Different model.' },
      ],
      criteria: [{ spec: 80, criterion: 'Runs on push', status: 'unclear', evidence: 'live check' }],
    }, { ...meta, omitted: ['logo.png'] })
    expect(c).toContain('### Spec review: 2 findings')
    expect(c).toContain('- **Not asked for by the spec** (`app/x.vue`, #80): Not asked for.')
    expect(c).toContain('- **Departure not listed**: Different model.')
    expect(c).toContain('| #80 | Runs on push | ❔ unclear | live check |')
    expect(c).toContain('`logo.png`')
  })
})
