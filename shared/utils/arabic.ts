/**
 * Arabic text helpers shared by the client and the server.
 */

// Tashkeel (harakat), superscript alef, and tatweel.
const DIACRITICS = /[ً-ْٰـ]/g

/** The spelling without its harakat: what search, slugs and the canonical form use. */
export function bareForm(input: string): string {
  return input.normalize('NFKC').replace(DIACRITICS, '').replace(/\s+/g, ' ').trim()
}

/** Whether the text carries any harakat (or tatweel) at all. */
export function hasDiacritics(input: string): boolean {
  return new RegExp(DIACRITICS.source).test(input.normalize('NFKC'))
}

/**
 * A dialect form and its vowelled spelling (entries.form, entries.form_vocalized):
 * يغنج and يِغَنِّج. The bare form is canonical, searchable and the address of
 * the form page; the vowelled one is for readers, and it must be the same
 * word: strip its harakat and the bare form must come out. A form typed with
 * harakat and no separate vowelled spelling is split, not refused, since
 * that is how 3,000 forms were written before the field existed.
 *
 * Returns null when the two disagree — the caller turns that into a 400.
 */
export function splitForm(form: string, vocalized?: string | null): { form: string, formVocalized: string | null } | null {
  const v = (vocalized ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim()
  if (!v) {
    return hasDiacritics(form) ? { form: bareForm(form), formVocalized: form.normalize('NFKC').replace(/\s+/g, ' ').trim() } : { form: bareForm(form), formVocalized: null }
  }
  if (bareForm(v) !== bareForm(form)) return null
  // A vowelled spelling without a single mark adds nothing.
  return { form: bareForm(form), formVocalized: hasDiacritics(v) ? v : null }
}

/**
 * Normalises Arabic text for indexing and searching.
 * The original spelling is always stored and displayed; only the index uses this.
 */
export function normalizeArabic(input: string): string {
  return input
    .normalize('NFKC')
    .replace(DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Letters a Persian or Urdu keyboard types where Arabic has its own (#60):
 * the same letter to a reader, a different code point to the index, so «کوخ»
 * typed in Tehran or Karachi missed «كوخ». NFKC leaves them alone.
 */
const KEYBOARD_LETTERS: Record<string, string> = {
  'ک': 'ك', // U+06A9 keheh, the Persian kaf
  'ڪ': 'ك', // U+06AA swash kaf
  'ی': 'ي', // U+06CC Farsi yeh
  'ې': 'ي', // U+06D0
  'ے': 'ي', // U+06D2 Urdu yeh barree
  'ھ': 'ه', // U+06BE Urdu heh doachashmee
  'ە': 'ه', // U+06D5 ae
  'ۀ': 'ه', // U+06C0 heh with yeh above, the Persian ezafe ending
}
const KEYBOARD_RE = new RegExp(`[${Object.keys(KEYBOARD_LETTERS).join('')}]`, 'g')

export function foldKeyboardLetters(input: string): string {
  return input.replace(KEYBOARD_RE, c => KEYBOARD_LETTERS[c]!)
}

/**
 * What a typed search is matched and logged by (server/api/words, the miss
 * reports): normalizeArabic() after the keyboard letters are folded. Only the
 * search folds them; stored forms keep normalizeArabic() alone, so no index
 * key changes, and the two forms the site holds with such letters (Gulf
 * «کمبل», Moroccan «الغاردیان») are a matter for their pages.
 */
export function searchKey(input: string): string {
  return normalizeArabic(foldKeyboardLetters(input))
}

/** The letters /g/ is written with: ق where it comes from a qaf, and the dialect letters گ ڭ ڨ ݣ. */
const GAF_CLASS = '[قگڭڨݣ]'

/**
 * A forgiving second try for a search that found nothing (server/api/words).
 * Turns a normalised term into a regular expression that also accepts the
 * spellings people drift between when they write a dialect word:
 *
 *   - a leading ال (or وال، بال، فال، كال، لل) is dropped from each word, so
 *     «الغريب» finds «غريب»; the substring match already covers the reverse;
 *   - ت/ث, د/ذ, ض/ظ count as one letter, and so do ق گ ڭ ڨ ݣ: كمترة is how
 *     Cairo spells كمثرة, گريب how Baghdad spells قريب, منڨالة how Tunis
 *     spells منقالة, and Morocco writes its g as گ، ڭ or ݣ;
 *   - a word-final ا، ي، ه count as one letter (normalizeArabic has already made
 *     ى into ي and ة into ه), so كمترا، كمترى and كمترة meet.
 *
 * Returns null when a word is left with under two letters, or when the loose
 * form is no different from the term (the first search already tried it).
 */
export function looseArabicPattern(term: string): string | null {
  // ال comes off only if three letters stay: «الله» is not «ال» + «له».
  const words = term.split(' ').map(w => w.replace(/^(?:[وفبك]?ال|لل)(?=...)/, ''))
  if (!words.every(w => w.length >= 2)) return null
  const letter: Record<string, string> = {
    ت: '[تث]', ث: '[تث]', د: '[دذ]', ذ: '[دذ]', ض: '[ضظ]', ظ: '[ضظ]',
    ق: GAF_CLASS, گ: GAF_CLASS, ڭ: GAF_CLASS, ڨ: GAF_CLASS, ݣ: GAF_CLASS,
  }
  const escape = (c: string) => /[\\^$.|?*+()[\]{}-]/.test(c) ? `\\${c}` : c
  const pattern = words.map(w => [...w].map((c, i) => {
    // A two-letter word keeps its last letter: «لا» and «له» are different words.
    if (w.length >= 3 && i === w.length - 1 && 'ايه'.includes(c)) return '[ايه]'
    return letter[c] ?? escape(c)
  }).join('')).join(' ')
  return pattern === term ? null : pattern
}

/**
 * A normalised form folded by the same equivalences as looseArabicPattern():
 * two forms with the same key are one word spelled two ways, not two words.
 * «كمترة» and «كمثرى» share a key; «بندورة» and «طماطم» do not.
 */
export function looseArabicKey(normalized: string): string {
  const letter: Record<string, string> = { ث: 'ت', ذ: 'د', ظ: 'ض', گ: 'ق', ڭ: 'ق', ڨ: 'ق', ݣ: 'ق' }
  return normalized.split(' ')
    .map(w => w.replace(/^(?:[وفبك]?ال|لل)(?=...)/, ''))
    .map(w => [...w].map((c, i) => {
      if (w.length >= 3 && i === w.length - 1 && 'ايه'.includes(c)) return 'ا'
      return letter[c] ?? c
    }).join(''))
    .join(' ')
}

/** What slugify() strips, and so what a form page's key must ignore too. */
export const SLUG_PUNCTUATION = '.,;:!?()-«»"\'…؟،؛'

/**
 * The key a dialect form's own page (/f/…) is found by: the normalised form
 * without punctuation, so that «نعمل إيه دلوقتي؟», its slug
 * «نعمل-إيه-دلوقتي» and «هلّق» beside «هلق» each land on one page. The SQL in
 * server/utils/forms.ts computes the same thing from entries.form_normalized.
 */
export function formKey(input: string): string {
  return normalizeArabic([...input].filter(c => !SLUG_PUNCTUATION.includes(c)).join(''))
}

/**
 * The "Arabic script only" rule. Allows Arabic blocks, digits (both kinds),
 * whitespace and common punctuation. Any Latin letter fails.
 */
const ALLOWED = /^[؀-ۿݐ-ݿࢠ-ࣿ٠-٩۰-۹0-9\s.,;:!?()\-«»"'…؟،؛]*$/

export function isArabicOnly(input: string): boolean {
  return ALLOWED.test(input.normalize('NFKC'))
}

export function assertArabic(field: string, value: string | null | undefined): void {
  if (value == null || value === '') return
  if (!isArabicOnly(value)) {
    throw createError({ statusCode: 400, statusMessage: `الحقل "${field}" يجب أن يكون بالحروف العربية فقط` })
  }
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'

/** Renders a number with Arabic-Indic digits: «١٨», not «18». */
export function arabicDigits(n: number): string {
  return String(n).replace(/[0-9]/g, d => ARABIC_DIGITS[+d]!)
}

/**
 * A word's slug (docs/REACH.md, Phase R5): the headword itself, made fit for
 * a URL path segment — `/w/سيارة` rather than `/w/123`. Browsers and WhatsApp
 * render the Arabic in a preview even though the href is percent-encoded, so
 * unlike normalizeArabic() above this keeps the real spelling — ة stays ة,
 * ى stays ى — and only strips what a URL cannot carry cleanly: diacritics
 * (fragile once percent-encoded, and invisible to a reader either way),
 * spaces (become hyphens, so a phrase headword does not turn into
 * percent-encoded %20s), and punctuation (a slug that ends in «؟» reads
 * strangely once it is a link rather than a sentence).
 *
 * Never unique by itself — a homograph is a real possibility in a dictionary
 * this size — so the caller appends -2, -3, … on collision.
 */
export function slugify(headword: string): string {
  return [...headword.normalize('NFKC').replace(DIACRITICS, '')]
    .filter(c => !SLUG_PUNCTUATION.includes(c))
    .join('')
    .trim()
    .replace(/\s+/g, '-')
}
