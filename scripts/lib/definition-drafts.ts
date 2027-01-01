/**
 * Reads a checked file of draft definitions (#22), such as
 * docs/seed/definitions-drafts.md. Pure, so tests/unit/definition-drafts.test.ts
 * can check it; scripts/definitions-apply.ts sends what it returns.
 *
 * One word per line:
 *
 *   - [x] **[أخ](https://lahga.fyi/w/…)** · 82 · ذكرٌ يشاركك في الأبوين أو في أحدهما.
 *
 * Only ticked lines count: «[x]» means a person read the definition and it is
 * right as it stands, or as they rewrote it in place. A line ending in «drop»
 * is left out even when ticked, and so is an unticked one. The indented lines
 * under a word (a note, its forms) are not part of it.
 */
export type DefinitionDraft = { wordId: number, headword: string, definition: string }

const LINE = /^- \[([ xX])\] \*\*\[([^\]]+)\]\([^)]*\)\*\* · (\d+) · (.+)$/

export function parseDefinitionDrafts(text: string): { ticked: DefinitionDraft[], open: number, dropped: number } {
  const ticked: DefinitionDraft[] = []
  let open = 0, dropped = 0
  for (const raw of text.split('\n')) {
    const m = LINE.exec(raw.trimEnd())
    if (!m) continue
    const [, box, headword, id, rest] = m as unknown as [string, string, string, string, string]
    if (/(^|\s)`?drop`?$/i.test(rest.trim())) { dropped++; continue }
    if (box === ' ') { open++; continue }
    ticked.push({ wordId: Number(id), headword, definition: rest.trim() })
  }
  return { ticked, open, dropped }
}
