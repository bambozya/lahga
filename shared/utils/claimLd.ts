import type { Claim } from './claims'
import { dialectTag } from './dialectTags'
import { AI_NAME } from './sources'

/**
 * A line as a schema.org `Claim`, for the JSON-LD of the word and form pages
 * (#64, decision 20 in docs/REFERENCE.md). Built from the same `claim`,
 * `source` and `url` the APIs return (server/utils/claims.ts), so the page,
 * the API and the JSON-LD cannot disagree.
 *
 *   @id, url              the line's permanent address, /c/<id> (#63)
 *   about                 the word's DefinedTerm, by its address
 *   text                  «<form> تعني «<headword>» (<dialect>)»
 *   inLanguage            the dialect's BCP-47 tag
 *   creativeWorkStatus    draft, confirmed, cited or disputed
 *   isBasedOn             a lexicon's name, address and licence; for an AI
 *                         draft, «ذكاء اصطناعي», and never the model
 *   digitalSourceType     for an AI draft, schema.org's mark for content a
 *                         trained model made (the IPTC code)
 *   author                for a line added on the site, its contributors
 *   interactionStatistic  how many people said «yes», as AgreeAction
 *
 * Retired lines are not on the pages, so they never reach here.
 */

/** What the APIs give for a line's source (LineSource in server/utils/claims.ts). */
export interface LdSource { kind: string, name: string, url: string | null, licence: string | null }

export interface LdLine {
  url: string
  form: string
  dialect: { slug: string, nameAr: string }
  claim: Claim
  source: LdSource | null
}

/** The word a line belongs to: its address is the @id of its DefinedTerm. */
export interface LdTerm { url: string, headword: string }

/** Licences schema.org can take as an address. Any other stays a name, which is all the source gave. */
const LICENCE_URLS: Record<string, string> = {
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/',
}

function licence(name: string | null) {
  if (!name) return undefined
  return LICENCE_URLS[name] ?? { '@type': 'CreativeWork', name }
}

function provenance(source: LdSource | null): Record<string, unknown> {
  switch (source?.kind) {
    case 'dictionary':
    case 'wiki': {
      const license = licence(source.licence)
      return {
        isBasedOn: {
          '@type': 'CreativeWork',
          name: source.name,
          ...(source.url ? { url: source.url } : {}),
          ...(license ? { license } : {}),
        },
      }
    }
    // Not `author`: schema.org takes only a Person or an Organization there.
    case 'model':
      return {
        isBasedOn: { '@type': 'SoftwareApplication', name: AI_NAME },
        digitalSourceType: 'https://schema.org/TrainedAlgorithmicMediaDigitalSource',
      }
    case 'contributor':
      return { author: { '@type': 'Organization', name: source.name } }
    default:
      return {}
  }
}

export function lineClaim(line: LdLine, term: LdTerm): Record<string, unknown> {
  return {
    '@type': 'Claim',
    '@id': line.url,
    url: line.url,
    about: { '@type': 'DefinedTerm', '@id': term.url, name: term.headword },
    text: `${line.form} تعني «${term.headword}» (${line.dialect.nameAr})`,
    inLanguage: dialectTag(line.dialect.slug),
    creativeWorkStatus: line.claim.status,
    ...provenance(line.source),
    interactionStatistic: {
      '@type': 'InteractionCounter',
      interactionType: 'https://schema.org/AgreeAction',
      userInteractionCount: line.claim.people,
    },
  }
}

/** One JSON-LD block holding every line of a page, or nothing for a page without lines. */
export function claimsBlock(claims: Record<string, unknown>[]): Record<string, unknown> | undefined {
  return claims.length ? { '@context': 'https://schema.org', '@graph': claims } : undefined
}
