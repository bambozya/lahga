import { describe, expect, it } from 'vitest'
import { claimsBlock, lineClaim, type LdLine, type LdSource } from '../../shared/utils/claimLd'
import type { Claim } from '../../shared/utils/claims'

const term = { url: 'https://lahga.fyi/w/غد', headword: 'غد' }
const egyptian = { slug: 'egyptian', nameAr: 'مصري' }
const claim = (status: Claim['status'], people: number, extra: Partial<Claim> = {}): Claim =>
  ({ status, confirmed: status === 'confirmed', cited: status === 'cited', people, ...extra })
const line = (c: Claim, source: LdSource | null): LdLine => ({ url: 'https://lahga.fyi/c/41', form: 'بكرة', dialect: egyptian, claim: c, source })

/** What every line carries, whatever its status. */
const common = {
  '@type': 'Claim',
  '@id': 'https://lahga.fyi/c/41',
  url: 'https://lahga.fyi/c/41',
  about: { '@type': 'DefinedTerm', '@id': 'https://lahga.fyi/w/غد', name: 'غد' },
  text: 'بكرة تعني «غد» (مصري)',
  inLanguage: 'arz',
}
const agree = (n: number) => ({
  interactionStatistic: { '@type': 'InteractionCounter', interactionType: 'https://schema.org/AgreeAction', userInteractionCount: n },
})

describe('lineClaim (#64: each line as a schema.org Claim)', () => {
  it('a draft from a language model names no model', () => {
    const model = { kind: 'model', name: 'ذكاء اصطناعي، سبتمبر ٢٠٢٦', url: null, licence: null }
    expect(lineClaim(line(claim('draft', 0), model), term)).toEqual({
      ...common,
      creativeWorkStatus: 'draft',
      isBasedOn: { '@type': 'SoftwareApplication', name: 'ذكاء اصطناعي' },
      digitalSourceType: 'https://schema.org/TrainedAlgorithmicMediaDigitalSource',
      ...agree(0),
    })
  })

  it('a confirmed line counts its speakers', () => {
    const contributors = { kind: 'contributor', name: 'مساهمو لهجة', url: null, licence: null }
    expect(lineClaim(line(claim('confirmed', 3), contributors), term)).toEqual({
      ...common,
      creativeWorkStatus: 'confirmed',
      author: { '@type': 'Organization', name: 'مساهمو لهجة' },
      ...agree(3),
    })
  })

  it('a cited line is based on its lexicon, with the licence as an address', () => {
    const maknuune = { kind: 'dictionary', name: 'معجم مكنونة للعربية الفلسطينية', url: 'https://sites.google.com/nyu.edu/palestine-lexicon', licence: 'CC BY-SA 4.0' }
    expect(lineClaim(line(claim('cited', 0), maknuune), term)).toEqual({
      ...common,
      creativeWorkStatus: 'cited',
      isBasedOn: {
        '@type': 'CreativeWork',
        name: 'معجم مكنونة للعربية الفلسطينية',
        url: 'https://sites.google.com/nyu.edu/palestine-lexicon',
        license: 'https://creativecommons.org/licenses/by-sa/4.0/',
      },
      ...agree(0),
    })
  })

  it('a disputed line keeps its source, and a licence without an address stays a name', () => {
    const wiktionary = { kind: 'wiki', name: 'ويكاموس، عبر kaikki.org', url: 'https://kaikki.org/dictionary/', licence: 'CC BY-SA' }
    expect(lineClaim(line(claim('disputed', 2, { cited: true }), wiktionary), term)).toEqual({
      ...common,
      creativeWorkStatus: 'disputed',
      isBasedOn: {
        '@type': 'CreativeWork',
        name: 'ويكاموس، عبر kaikki.org',
        url: 'https://kaikki.org/dictionary/',
        license: { '@type': 'CreativeWork', name: 'CC BY-SA' },
      },
      ...agree(2),
    })
  })

  it('a line with no known source claims none', () => {
    const unknown = { kind: 'unknown', name: 'مصدر غير معروف', url: null, licence: null }
    for (const source of [unknown, null]) {
      const ld = lineClaim(line(claim('draft', 0), source), term)
      expect(ld).not.toHaveProperty('isBasedOn')
      expect(ld).not.toHaveProperty('author')
    }
  })
})

describe('claimsBlock', () => {
  it('puts every line in one block, and leaves a page without lines without one', () => {
    expect(claimsBlock([{ a: 1 }, { b: 2 }])).toEqual({ '@context': 'https://schema.org', '@graph': [{ a: 1 }, { b: 2 }] })
    expect(claimsBlock([])).toBeUndefined()
  })
})
