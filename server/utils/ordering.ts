import { wilson } from './votes'

/**
 * The order the dialect forms of a word are read in, on the word's own page and
 * on a result card alike: best-supported entry first (the Wilson lower bound
 * rewards agreement, not volume), then gathered by top-level dialect so one
 * region's forms stay together, the regions themselves strongest-first.
 *
 * A card shows the result flat and the page shows it a region at a time, but
 * they must not disagree about which form comes first.
 */
export function groupByRegion<T extends { id: number, rank: number, score: number, group: { slug: string, nameAr: string } }>(entries: T[]) {
  const sorted = [...entries].sort((a, b) => b.rank - a.rank || b.score - a.score || a.id - b.id)
  const groups: Record<string, { slug: string, nameAr: string, entries: T[] }> = {}
  for (const e of sorted) {
    groups[e.group.slug] ??= { ...e.group, entries: [] }
    groups[e.group.slug]!.entries.push(e)
  }
  return Object.values(groups).sort((a, b) => (b.entries[0]?.rank ?? 0) - (a.entries[0]?.rank ?? 0))
}

type DialectRef = { slug: string, nameAr: string }

/**
 * The group a dialect is read under: its region for a sub-dialect (قاهري is
 * read with مصري), itself for a region. The SQL side says the same thing as
 * `coalesce(parent_id, id)`.
 */
export function dialectGroup(dialect: DialectRef & { parent?: DialectRef | null }): DialectRef {
  const g = dialect.parent ?? dialect
  return { slug: g.slug, nameAr: g.nameAr }
}

type CardLink = {
  status: string
  entry: {
    id: number, form: string, formVocalized?: string | null, score: number, upvotes: number, downvotes: number, status: string,
    dialect: DialectRef & { parent?: DialectRef | null }
  }
}

/**
 * A word's forms as a result card lists them (the search results, the
 * divergence ranking): live links to live entries only, flat, in the same
 * order the word's own page reads them in.
 */
export function cardEntries(links: CardLink[]) {
  const entries = links
    .filter(l => l.status === 'active' && l.entry.status === 'active')
    .map(l => ({
      id: l.entry.id,
      form: l.entry.form,
      formVocalized: l.entry.formVocalized ?? null,
      score: l.entry.score,
      rank: wilson(l.entry.upvotes, l.entry.downvotes),
      dialect: { slug: l.entry.dialect.slug, nameAr: l.entry.dialect.nameAr },
      group: dialectGroup(l.entry.dialect),
    }))
  return groupByRegion(entries)
    .flatMap(g => g.entries)
    .map(e => ({ id: e.id, form: e.form, formVocalized: e.formVocalized, dialect: e.dialect }))
}

type SpelledLink = CardLink & { entry: CardLink['entry'] & { formNormalized: string, spellings?: { form: string, formNormalized: string }[] } }

/**
 * When a search finds a word only through one of its other spellings
 * («كتابات أخرى»): which spelling, of which form, in which dialect (#76).
 * «علاه» finds لماذا through the Algerian علاش, and the page says so instead
 * of calling the result a near-spelling. Null when the term is in the
 * headword or a live form itself, since then the card already shows it. The
 * first form in card order wins. `term` and the stored forms are both
 * normalised, and the test is the search's own: the term anywhere inside.
 */
export function spellingHit(word: { headwordNormalized: string, links: SpelledLink[] }, term: string) {
  if (!term) return null
  const live = word.links.filter(l => l.status === 'active' && l.entry.status === 'active')
  if (word.headwordNormalized.includes(term) || live.some(l => l.entry.formNormalized.includes(term))) return null
  const byId = new Map(live.map(l => [l.entry.id, l.entry]))
  for (const card of cardEntries(live)) {
    const entry = byId.get(card.id)!
    const spelling = entry.spellings?.find(sp => sp.formNormalized.includes(term))
    if (spelling) return { spelling: spelling.form, form: entry.form, dialect: card.dialect }
  }
  return null
}
