import { describe, expect, it } from 'vitest'
import { looselySame, planFold, type FoldEntry, type FoldLink } from '../../shared/utils/fold'

const line = (id: number, wordId: number, more: Partial<FoldLink> = {}): FoldLink => ({ id, wordId, status: 'active', needsReview: true, ...more })
const entry = (id: number, form: string, links: FoldLink[], more: Partial<FoldEntry> = {}): FoldEntry => ({
  id, dialectId: 1, form, status: 'active', pronunciation: null, meaning: null, notes: null, spellings: [], links, ...more,
})

describe('planFold (#70: one entry where a dialect has two)', () => {
  it('moves a line under another word, so the kept entry hangs under both', () => {
    // Algerian ڭعدة under تجمّع (word 10) into قعدة under جلسة أصدقاء (word 20).
    const plan = planFold({ absorb: entry(1, 'ڭعدة', [line(100, 10)]), keep: entry(2, 'قعدة', [line(200, 20)]), examples: [] })
    expect(plan).toMatchObject({ move: [100], retire: [], check: [], spellings: ['ڭعدة'] })
  })

  it('retires the line where the kept entry already hangs under the word', () => {
    // Gulf گلب and قلب, both under قلب (word 10).
    const plan = planFold({ absorb: entry(1, 'گلب', [line(100, 10)]), keep: entry(2, 'قلب', [line(200, 10)]), examples: [] })
    expect(plan).toMatchObject({ move: [], retire: [{ linkId: 100, keptLinkId: 200 }], check: [] })
  })

  it('checks the kept line when the retired one was checked and the kept one is a draft', () => {
    const checked = planFold({ absorb: entry(1, 'تلاتة', [line(100, 10, { needsReview: false })]), keep: entry(2, 'ثلاثة', [line(200, 10)]), examples: [] })
    expect(checked).toMatchObject({ check: [200] })
    const bothDrafts = planFold({ absorb: entry(1, 'تلاتة', [line(100, 10)]), keep: entry(2, 'ثلاثة', [line(200, 10)]), examples: [] })
    expect(bothDrafts).toMatchObject({ check: [] })
    const keptCited = planFold({ absorb: entry(1, 'تلاتة', [line(100, 10)]), keep: entry(2, 'ثلاثة', [line(200, 10, { needsReview: false })]), examples: [] })
    expect(keptCited).toMatchObject({ check: [] })
  })

  it('moves the live examples and leaves the retired ones', () => {
    const plan = planFold({
      absorb: entry(1, 'گهوة', [line(100, 10)]), keep: entry(2, 'قهوة', [line(200, 10)]),
      examples: [{ id: 7, status: 'active' }, { id: 8, status: 'deleted' }],
    })
    expect(plan).toMatchObject({ examples: [7] })
  })

  it('puts the absorbed form and its spellings under the kept one, once each', () => {
    const plan = planFold({
      absorb: entry(1, 'هادا', [line(100, 10)], { spellings: ['هاد', 'هدا'] }),
      keep: entry(2, 'هاذا', [line(200, 10)], { spellings: ['هدا'] }),
      examples: [],
    })
    expect(plan).toMatchObject({ spellings: ['هدا', 'هادا', 'هاد'], dropped: [] })
  })

  it('reports the spellings that do not fit under the limit', () => {
    const many = ['اا', 'بب', 'تت', 'ثث', 'جج', 'حح', 'خخ']
    const plan = planFold({ absorb: entry(1, 'دد', [], { spellings: ['ذذ', 'رر'] }), keep: entry(2, 'سس', [], { spellings: many }), examples: [] })
    expect(plan).toMatchObject({ spellings: [...many, 'دد'], dropped: ['ذذ', 'رر'] })
  })

  it('takes the pronunciation only when the kept entry has none, and hands back a meaning it cannot carry', () => {
    const plan = planFold({
      absorb: entry(1, 'گلب', [line(100, 10)], { pronunciation: 'g a l b', meaning: 'القلب، والوسط أيضاً', notes: 'كذلك' }),
      keep: entry(2, 'قلب', [line(200, 10)], { notes: 'كذلك' }),
      examples: [],
    })
    expect(plan).toMatchObject({ pronunciation: 'g a l b', left: { meaning: 'القلب، والوسط أيضاً', notes: null } })
    const hasOne = planFold({ absorb: entry(1, 'گلب', [], { pronunciation: 'g a l b' }), keep: entry(2, 'قلب', [], { pronunciation: 'q a l b' }), examples: [] })
    expect(hasOne).toMatchObject({ pronunciation: null })
  })

  it('refuses two dialects, one entry, a gone entry, and a retired kept line under the same word', () => {
    const a = entry(1, 'گلب', [line(100, 10)])
    expect(planFold({ absorb: a, keep: entry(2, 'قلب', [], { dialectId: 2 }), examples: [] })).toEqual({ refuse: 'dialect' })
    expect(planFold({ absorb: a, keep: a, examples: [] })).toEqual({ refuse: 'same' })
    expect(planFold({ absorb: a, keep: entry(2, 'قلب', [], { status: 'deleted' }), examples: [] })).toEqual({ refuse: 'gone' })
    expect(planFold({ absorb: a, keep: null, examples: [] })).toEqual({ refuse: 'gone' })
    expect(planFold({ absorb: a, keep: entry(2, 'قلب', [line(200, 10, { status: 'deleted' })]), examples: [] })).toEqual({ refuse: 'retired-line', wordId: 10 })
  })

  it('ignores the absorbed entry\'s retired lines', () => {
    const plan = planFold({ absorb: entry(1, 'گلب', [line(100, 10, { status: 'deleted' }), line(101, 11)]), keep: entry(2, 'قلب', [line(200, 10)]), examples: [] })
    expect(plan).toMatchObject({ move: [101], retire: [] })
  })
})

describe('looselySame', () => {
  it('meets the spellings the C6 merges are about, and nothing further', () => {
    expect(looselySame('اگعد', 'اقعد')).toBe(true)
    expect(looselySame('دبانة', 'ذبانة')).toBe(true)
    expect(looselySame('ڭعدة', 'قعدة')).toBe(true)
    expect(looselySame('كتير', 'كثير')).toBe(true)
    expect(looselySame('بندورة', 'طماطم')).toBe(false)
    expect(looselySame('يقول', 'يقعد')).toBe(false)
  })
})
