import { describe, expect, it } from 'vitest'
import { planCodaChange, revowel, type CodaTarget } from '../../shared/utils/coda'
import { batchText, isKept, parseCodaAnswers, type CodaItem } from '../../scripts/lib/coda-review'

const draft = { status: 'active', needsReview: true }
const confirmed = { status: 'active', needsReview: false }

function target(over: Partial<CodaTarget> = {}, entry: Partial<NonNullable<CodaTarget['entry']>> = {}): CodaTarget {
  return { entry: { form: 'گلب', formVocalized: null, status: 'active', ...entry }, links: [draft], spellings: [], clash: false, ...over }
}
const change = (to = 'قلب', from = 'گلب') => ({ entryId: 1, from, to })

describe('planCodaChange (#46: writing a reviewed spelling)', () => {
  it('writes the new form on an all-draft entry and keeps the old one as a spelling', () => {
    expect(planCodaChange(target(), change())).toEqual({ form: 'قلب', formVocalized: null, spellings: ['گلب'] })
  })

  it('keeps the spellings already there, and drops one the new form equals', () => {
    expect(planCodaChange(target({ spellings: ['جلب', 'قلب'] }), change())).toEqual({ form: 'قلب', formVocalized: null, spellings: ['جلب', 'گلب'] })
  })

  it('never touches an entry with a cited or confirmed line', () => {
    expect(planCodaChange(target({ links: [draft, confirmed] }), change())).toEqual({ skip: 'not-draft' })
  })

  it('ignores hidden lines but needs one live line', () => {
    expect(planCodaChange(target({ links: [draft, { status: 'hidden', needsReview: false }] }), change())).toHaveProperty('form', 'قلب')
    expect(planCodaChange(target({ links: [{ status: 'deleted', needsReview: true }] }), change())).toEqual({ skip: 'gone' })
    expect(planCodaChange(target({ entry: null }), change())).toEqual({ skip: 'gone' })
    expect(planCodaChange(target({}, { status: 'hidden' }), change())).toEqual({ skip: 'gone' })
  })

  it('refuses a form that changed since the batch, or is already right', () => {
    expect(planCodaChange(target({}, { form: 'قلب' }), change())).toEqual({ skip: 'changed' })
    expect(planCodaChange(target(), change('گلب'))).toEqual({ skip: 'same' })
  })

  it('refuses a spelling that is not bare Arabic', () => {
    expect(planCodaChange(target(), change('galb'))).toEqual({ skip: 'invalid' })
    expect(planCodaChange(target(), change('قَلب'))).toEqual({ skip: 'invalid' })
    expect(planCodaChange(target(), change(''))).toEqual({ skip: 'invalid' })
  })

  it('leaves a merge to a person', () => {
    expect(planCodaChange(target({ clash: true }), change())).toEqual({ skip: 'exists' })
  })

  it('carries the harakat over, or leaves the entry to a person', () => {
    expect(planCodaChange(target({}, { formVocalized: 'گَلْب' }), change())).toMatchObject({ form: 'قلب', formVocalized: 'قَلْب' })
    expect(planCodaChange(target({}, { form: 'ماتقلقش', formVocalized: 'مَاتِقْلَقْش' }), change('ما تقلقش', 'ماتقلقش'))).toEqual({ skip: 'vowelled' })
  })

  it('changes a final ه to ة, though both read the same to search', () => {
    expect(planCodaChange(target({}, { form: 'مدرسه' }), change('مدرسة', 'مدرسه'))).toEqual({ form: 'مدرسة', formVocalized: null, spellings: [] })
  })
})

describe('revowel', () => {
  it('moves each mark onto the letter in the same place', () => {
    expect(revowel('يِگُول', 'يگول', 'يقول')).toBe('يِقُول')
    expect(revowel('تَلَاتَة', 'تلاتة', 'ثلاثة')).toBe('ثَلَاثَة')
  })
  it('gives up when the letters do not line up', () => {
    expect(revowel('يِگُول', 'يگول', 'يقولو')).toBeNull()
    expect(revowel('يِگُولْ', 'يكول', 'يقول')).toBeNull()
  })
})

const items: CodaItem[] = [
  { entry_id: 1, dialect: 'gulf', headword: 'قلب', form: 'گلب', rule: 'gaf', suggestion: 'قلب', evidence: 'قلب' },
  { entry_id: 2, dialect: 'najdi', headword: 'الآن', form: 'توه', rule: 'taa-marbuta', suggestion: 'توة', evidence: 'توة' },
  { entry_id: 3, dialect: 'egyptian', headword: 'ثلاثة', form: 'تلاتة', rule: 'etymological', suggestion: 'ثلاثة', evidence: 'ثلاثة' },
  { entry_id: 4, dialect: 'iraqi', headword: 'يقول', form: 'يگول', rule: 'gaf', suggestion: 'يقول', evidence: null },
]

describe('the reviewer batches', () => {
  it('numbers one line per flag', () => {
    const text = batchText('batch-01', items)
    expect(text).toContain('1 | gulf | قلب | گلب | قلب | gaf')
    expect(text).toContain('4 | iraqi | يقول | يگول | يقول | gaf')
  })

  it('reads every kind of answer, in or out of a code block', () => {
    const { answers, problems } = parseCodaAnswers('```\n1 | ok\n2 | keep | adverb, the ه is a pronoun\n3 | other | تلاته | why not\n4 | unsure\n```', items)
    expect(problems).toEqual([])
    expect(answers.get(1)).toEqual({ verdict: 'ok', to: 'قلب' })
    expect(answers.get(2)).toEqual({ verdict: 'keep', why: 'adverb, the ه is a pronoun' })
    expect(answers.get(3)).toEqual({ verdict: 'other', to: 'تلاته', why: 'why not' })
    expect(answers.get(4)).toEqual({ verdict: 'unsure' })
  })

  it('lists what it cannot use instead of guessing', () => {
    const { answers, problems } = parseCodaAnswers('1 | maybe\n2 | other | - | no idea\n9 | ok\n3 | other | thalatha', items)
    expect(answers.size).toBe(0)
    expect(problems).toHaveLength(4)
  })

  it('reads «other» with the form itself as keep', () => {
    expect(parseCodaAnswers('1 | other | گلب', items).answers.get(1)).toMatchObject({ verdict: 'keep' })
  })

  it('matches the keep list by dialect, rule and exact form', () => {
    const keep = [{ dialect: 'najdi', form: 'توه', rule: 'taa-marbuta' as const, why: '', at: '' }]
    expect(isKept(keep, items[1]!)).toBe(true)
    expect(isKept(keep, { ...items[1]!, dialect: 'gulf' })).toBe(false)
    expect(isKept(keep, { ...items[1]!, rule: 'gaf' })).toBe(false)
  })
})
