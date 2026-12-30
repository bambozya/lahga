import { arabicDigits } from './arabic'
import { MONTHS } from './sources'

/**
 * «المرجع»: a ready citation for a line or a word page (#65, decision 22 in
 * docs/REFERENCE.md). One Arabic sentence to paste into a text, and BibTeX
 * for researchers. Built here so the page and /llms.txt say the same.
 *
 * A line is cited by its permanent address, /c/<id> (#63), which outlives a
 * slug change or a merge. The status is the words the page shows for it
 * (claimLabel), so a draft is cited as a draft.
 */

export const DICTIONARY = 'لهجة، معجم اللهجات العربية'
export const LICENCE = 'CC BY-SA 4.0'

export interface LineCite {
  /** The line's address, /c/<id>. */
  url: string
  form: string
  dialect: string
  /** The word it means, in MSA: the page's headword. */
  headword: string
  /** The status as the page reads it (claimLabel). */
  status: string
}

export interface PageCite { url: string, headword: string }

/** «٣٠ كانون الأول ٢٠٢٦», the day the reader looked. */
export function accessedOn(day: Date): string {
  return `${arabicDigits(day.getDate())} ${MONTHS[day.getMonth()]} ${arabicDigits(day.getFullYear())}`
}

/** A day, or a placeholder in its place (/llms.txt shows the format with «<تاريخ الاطلاع>»). */
export type Day = Date | string
const on = (day: Day) => typeof day === 'string' ? day : accessedOn(day)

const isoDay = (day: Date) => `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`

/** «بكرة» (مصري) بمعنى «غد»، مسودة آلية. لهجة، معجم اللهجات العربية، <url>، اطُّلع عليه في ٣٠ كانون الأول ٢٠٢٦. */
export function lineCitation(line: LineCite, day: Day): string {
  return `«${line.form}» (${line.dialect}) بمعنى «${line.headword}»، ${line.status}. ${DICTIONARY}، ${line.url}، اطُّلع عليه في ${on(day)}.`
}

/** «غد» في اللهجات العربية. لهجة، معجم اللهجات العربية، <url>، اطُّلع عليه في ٣٠ كانون الأول ٢٠٢٦. */
export function pageCitation(page: PageCite, day: Day): string {
  return `«${page.headword}» في اللهجات العربية. ${DICTIONARY}، ${page.url}، اطُّلع عليه في ${on(day)}.`
}

/** What BibTeX reads as markup, so a form or a headword cannot break the entry. */
const tex = (s: string) => s.replace(/[\\{}%&#$_^~]/g, c => (c === '\\' ? '\\textbackslash{}' : c === '^' || c === '~' ? `\\${c}{}` : `\\${c}`))

function bibtex(key: string, title: string, address: string, note: string, day: Date): string {
  // Percent-encoded: \url{} in LaTeX does not take Arabic letters.
  const url = encodeURI(decodeURI(address))
  return [
    `@misc{${key},`,
    `  author = {{${DICTIONARY}}},`,
    `  title = {${tex(title)}},`,
    `  year = {${day.getFullYear()}},`,
    `  howpublished = {\\url{${url}}},`,
    `  url = {${url}},`,
    `  urldate = {${isoDay(day)}},`,
    `  note = {${tex(note)}}`,
    '}',
  ].join('\n')
}

/** The key is the line's id (lahga-c41): ASCII, and the same every time the line is cited. */
export function lineBibtex(line: LineCite, day: Date): string {
  const id = line.url.match(/\/c\/(\d+)$/)?.[1] ?? '0'
  return bibtex(`lahga-c${id}`, `${line.form} (${line.dialect}) بمعنى ${line.headword}`, line.url, `${line.status}. ${LICENCE}. اطُّلع عليه في ${isoDay(day)}`, day)
}

/** The key is the word's id (lahga-w12), since a page's own address is Arabic. */
export function pageBibtex(page: PageCite & { id: number }, day: Date): string {
  return bibtex(`lahga-w${page.id}`, `${page.headword} في اللهجات العربية`, page.url, `${LICENCE}. اطُّلع عليه في ${isoDay(day)}`, day)
}
