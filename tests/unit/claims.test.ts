import { describe, expect, it } from 'vitest'
import { claimLabel, claimStatus, type ClaimFacts } from '../../shared/utils/claims'
import { CONFIRM_SCORE, DISPUTE_VOTES, GUEST_WEIGHT } from '../../shared/config/rules'

/** An AI draft nobody has answered: the starting point each case changes. */
const draft: ClaimFacts = { linkStatus: 'active', sourceKind: 'model', needsReview: true, upvotes: 0, downvotes: 0, guestUp: 0, guestDown: 0 }
const line = (f: Partial<ClaimFacts>) => claimStatus({ ...draft, ...f })

describe('a line\'s status (#57)', () => {
  it('is a draft when a model wrote it and nobody answered', () => {
    expect(line({})).toEqual({ status: 'draft', confirmed: false, cited: false, people: 0 })
  })

  it('is retired once hidden or deleted, whatever else is true', () => {
    expect(line({ linkStatus: 'hidden' }).status).toBe('retired')
    expect(line({ linkStatus: 'deleted', sourceKind: 'wiki', upvotes: 5 }).status).toBe('retired')
  })

  it('is cited when the source is a dictionary or a wiki (decision 13)', () => {
    expect(line({ sourceKind: 'dictionary', needsReview: false })).toEqual({ status: 'cited', confirmed: false, cited: true, people: 0 })
    expect(line({ sourceKind: 'wiki', needsReview: false }).status).toBe('cited')
  })

  it('cites a lexicon line even if it still carries the mark', () => {
    expect(line({ sourceKind: 'wiki', needsReview: true }).status).toBe('cited')
  })

  it('does not count a lexicon line as confirmed just because it carries no mark', () => {
    expect(line({ sourceKind: 'dictionary', needsReview: false }).confirmed).toBe(false)
  })

  it('is confirmed at CONFIRM_SCORE net member votes', () => {
    expect(line({ upvotes: CONFIRM_SCORE })).toMatchObject({ status: 'confirmed', confirmed: true, people: CONFIRM_SCORE })
    expect(line({ upvotes: CONFIRM_SCORE, downvotes: 1 }).status).toBe('draft')
  })

  it('counts a guest at GUEST_WEIGHT, and as one person', () => {
    const guests = CONFIRM_SCORE / GUEST_WEIGHT
    expect(line({ guestUp: guests })).toMatchObject({ status: 'confirmed', people: guests })
    expect(line({ guestUp: guests - 1 }).status).toBe('draft')
    expect(line({ upvotes: 1, guestUp: 2 }).status).toBe(1 + 2 * GUEST_WEIGHT >= CONFIRM_SCORE ? 'confirmed' : 'draft')
  })

  it('is confirmed by a single yes from an expert or staff: the mark came off without the votes', () => {
    expect(line({ needsReview: false, upvotes: 1 })).toMatchObject({ status: 'confirmed', people: 1 })
    expect(line({ needsReview: false })).toMatchObject({ status: 'confirmed', people: 0 })
    expect(line({ sourceKind: 'contributor', needsReview: false }).status).toBe('confirmed')
  })

  it('is both confirmed and cited when speakers back a lexicon line', () => {
    expect(line({ sourceKind: 'wiki', needsReview: false, upvotes: CONFIRM_SCORE })).toEqual({ status: 'confirmed', confirmed: true, cited: true, people: CONFIRM_SCORE })
  })

  it('is disputed at DISPUTE_VOTES weighted yes and no at once (decision 14)', () => {
    expect(line({ upvotes: DISPUTE_VOTES, downvotes: DISPUTE_VOTES }).status).toBe('disputed')
    expect(line({ upvotes: DISPUTE_VOTES, guestDown: DISPUTE_VOTES / GUEST_WEIGHT }).status).toBe('disputed')
    expect(line({ upvotes: DISPUTE_VOTES, downvotes: DISPUTE_VOTES - 1 }).status).toBe('draft')
    expect(line({ upvotes: DISPUTE_VOTES + 2, downvotes: DISPUTE_VOTES }).status).toBe('disputed')
  })

  it('marks a dispute over a cited or confirmed line, and keeps both facts', () => {
    expect(line({ sourceKind: 'wiki', needsReview: false, upvotes: DISPUTE_VOTES + 2, downvotes: DISPUTE_VOTES }))
      .toEqual({ status: 'disputed', confirmed: true, cited: true, people: DISPUTE_VOTES + 2 })
  })

  it('treats a line with no source like an AI one', () => {
    expect(line({ sourceKind: null }).status).toBe('draft')
    expect(line({ sourceKind: 'unknown' }).status).toBe('draft')
  })
})

describe('what a line\'s status reads as (#58)', () => {
  const wiki = { slug: 'wiktionary', name: 'ويكاموس، عبر kaikki.org' }
  const ai = { slug: 'claude', name: 'ذكاء اصطناعي' }

  it('reads «مسودة آلية» for a draft', () => {
    expect(claimLabel(line({}), ai)).toBe('مسودة آلية')
  })

  it('names the lexicon by its short name', () => {
    expect(claimLabel(line({ sourceKind: 'wiki', needsReview: false }), wiki)).toBe('موثّقة: ويكاموس')
    expect(claimLabel(line({ sourceKind: 'dictionary', needsReview: false }), { slug: 'some-book', name: 'كتاب ما' })).toBe('موثّقة: كتاب ما')
  })

  it('counts the speakers in Arabic digits', () => {
    expect(claimLabel(line({ upvotes: 3 }), ai)).toBe('أكّدها متحدثون (٣)')
  })

  it('reads «متحدث موثوق» when staff or an expert confirmed it alone', () => {
    expect(claimLabel(line({ needsReview: false }), ai)).toBe('أكّدها متحدث موثوق')
    expect(claimLabel(line({ needsReview: false, upvotes: 1 }), ai)).toBe('أكّدها متحدث موثوق')
  })

  it('says both when speakers confirmed a cited line', () => {
    expect(claimLabel(line({ sourceKind: 'wiki', needsReview: false, upvotes: 2 }), wiki)).toBe('أكّدها متحدثون (٢) · موثّقة: ويكاموس')
  })

  it('reads «مختلف عليها» when speakers are split', () => {
    expect(claimLabel(line({ upvotes: 2, downvotes: 2 }), ai)).toBe('مختلف عليها')
  })
})
