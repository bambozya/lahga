import { describe, expect, it } from 'vitest'
import { accessedOn, lineBibtex, lineCitation, pageBibtex, pageCitation } from '../../shared/utils/cite'

const day = new Date(2026, 11, 30)
const line = { url: 'https://lahga.fyi/c/41', form: 'بكرة', dialect: 'مصري', headword: 'غد', status: 'مسودة آلية' }
const page = { id: 12, url: 'https://lahga.fyi/w/من-فضلك', headword: 'من فضلك' }

describe('«المرجع» (#65): a citation for a line and for a page', () => {
  it('writes the access day as the site writes months', () => {
    expect(accessedOn(day)).toBe('٣٠ كانون الأول ٢٠٢٦')
    expect(accessedOn(new Date(2027, 0, 5))).toBe('٥ كانون الثاني ٢٠٢٧')
  })

  it('cites a line by its permanent address, with its status', () => {
    expect(lineCitation(line, day)).toBe('«بكرة» (مصري) بمعنى «غد»، مسودة آلية. لهجة، معجم اللهجات العربية، https://lahga.fyi/c/41، اطُّلع عليه في ٣٠ كانون الأول ٢٠٢٦.')
  })

  it('cites a word page', () => {
    expect(pageCitation(page, day)).toBe('«من فضلك» في اللهجات العربية. لهجة، معجم اللهجات العربية، https://lahga.fyi/w/من-فضلك، اطُّلع عليه في ٣٠ كانون الأول ٢٠٢٦.')
  })

  it('takes a placeholder for the day, for /llms.txt', () => {
    expect(lineCitation(line, '<تاريخ الاطلاع>')).toContain('اطُّلع عليه في <تاريخ الاطلاع>.')
  })

  it('gives a line BibTeX keyed by its id', () => {
    expect(lineBibtex({ ...line, status: 'موثّقة: مكنونة' }, day)).toBe([
      '@misc{lahga-c41,',
      '  author = {{لهجة، معجم اللهجات العربية}},',
      '  title = {بكرة (مصري) بمعنى غد},',
      '  year = {2026},',
      '  howpublished = {\\url{https://lahga.fyi/c/41}},',
      '  url = {https://lahga.fyi/c/41},',
      '  urldate = {2026-12-30},',
      '  note = {موثّقة: مكنونة. CC BY-SA 4.0. اطُّلع عليه في 2026-12-30}',
      '}',
    ].join('\n'))
  })

  it('gives a page BibTeX keyed by the word id, with the address percent-encoded for LaTeX', () => {
    const bib = pageBibtex(page, day)
    expect(bib.split('\n')[0]).toBe('@misc{lahga-w12,')
    expect(bib).toContain('  title = {من فضلك في اللهجات العربية},')
    expect(bib).toContain(`  url = {https://lahga.fyi/w/${encodeURIComponent('من-فضلك')}},`)
    expect(bib).toContain('  note = {CC BY-SA 4.0. اطُّلع عليه في 2026-12-30}')
  })

  it('escapes what BibTeX would read as markup', () => {
    const bib = lineBibtex({ ...line, form: '50% & {x}', headword: 'a_b#c' }, day)
    expect(bib).toContain('  title = {50\\% \\& \\{x\\} (مصري) بمعنى a\\_b\\#c},')
  })
})
