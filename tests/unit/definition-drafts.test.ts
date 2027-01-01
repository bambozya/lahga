import { describe, expect, it } from 'vitest'
import { parseDefinitionDrafts } from '../../scripts/lib/definition-drafts'

const file = [
  '# #22: definitions',
  '',
  '- [x] **[أخ](https://lahga.fyi/w/%D8%A3%D8%AE)** · 82 · ذكرٌ يشاركك في الأبوين أو في أحدهما.',
  '  <small>خوي، أخوي</small>',
  '- [ ] **[أخت](https://lahga.fyi/w/x)** · 83 · أنثى تشاركك في الأبوين أو في أحدهما.',
  '- [X] **[فم](https://lahga.fyi/w/y)** · 111 · فتحة في الوجه يخرج منها الكلام.  ',
  '  ⚠ Hejazi «بز» looks wrong.',
  '- [x] **[رأس](https://lahga.fyi/w/z)** · 1411 · أعلى الجسم. `drop`',
  '- [ ] **[نوم](https://lahga.fyi/w/n)** · 122 · راحة طبيعية. drop',
].join('\n')

describe('parseDefinitionDrafts (#22: writing checked definitions)', () => {
  it('takes only ticked lines, with the id and the definition as written', () => {
    expect(parseDefinitionDrafts(file).ticked).toEqual([
      { wordId: 82, headword: 'أخ', definition: 'ذكرٌ يشاركك في الأبوين أو في أحدهما.' },
      { wordId: 111, headword: 'فم', definition: 'فتحة في الوجه يخرج منها الكلام.' },
    ])
  })

  it('counts what is left open and what is dropped, ticked or not', () => {
    const { open, dropped } = parseDefinitionDrafts(file)
    expect(open).toBe(1)
    expect(dropped).toBe(2)
  })

  it('ignores notes, forms and anything that is not a word line', () => {
    expect(parseDefinitionDrafts('  ⚠ note\n<small>x</small>\n- [x] no link · 5 · نص').ticked).toEqual([])
  })
})
