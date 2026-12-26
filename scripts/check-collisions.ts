/**
 * Would a seed file's headwords merge into words already on the site?
 *
 *   npm run check-collisions -- docs/seed/words-55-*.json
 *   npm run check-collisions -- docs/seed/words-*.json --url https://lahga.fyi
 *
 * The importer matches headwords after normalizeArabic(): diacritics gone,
 * hamza forms folded, ة read as ه. So «يُخرج» (take out) is the same word as
 * «يخرج» (go out) to it, and silently merges in (it happened, 2026-09-25).
 * This reads every live headword from the site's export (/data/lahga.json)
 * and reports each one whose normalized headword is identical to ours:
 *
 *   - spelt the same       → an intended merge (new forms on an existing page)
 *   - spelt differently    → a collision; rename the headword before importing
 *
 * It used to ask the site's search once per headword. Every headword not on
 * the site yet, the normal case for a new batch, was then logged as a search
 * miss, and our own checks filled the list meant for visitors (#61). The
 * export holds the same active words the search looks in, in one request.
 *
 * Exit code 1 on any collision, so it can gate an import like check-variety.
 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { normalizeArabic } from '../shared/utils/arabic'

type Word = { headword: string }
type Live = { words: { headword: string, slug: string }[] }

const args = process.argv.slice(2)
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined }
const url = (flag('url') ?? 'http://localhost:3000').replace(/\/$/, '')
const files = args.filter(a => a.endsWith('.json'))
if (!files.length) {
  console.error('\n  Usage: npm run check-collisions -- <seed-file.json…> [--url https://lahga.fyi]\n')
  process.exit(1)
}

console.log(`\n  Checking headwords against ${url}\n`)
const res = await fetch(`${url}/data/lahga.json`).catch((e: Error) => {
  console.error(`  ! ${url}/data/lahga.json: ${e.message}\n`)
  process.exit(1)
})
if (!res.ok) {
  console.error(`  ! ${url}/data/lahga.json answered ${res.status}\n`)
  process.exit(1)
}
const live: Live = await res.json()

/** Live words by the importer's key; one key can hold several spellings. */
const byKey = new Map<string, { headword: string, slug: string }[]>()
for (const l of live.words) {
  const key = normalizeArabic(l.headword)
  byKey.set(key, [...(byKey.get(key) ?? []), l])
}

let collisions = 0, merges = 0, total = 0
for (const file of files) {
  const doc: { words: Word[] } = JSON.parse(await readFile(resolve(file), 'utf8'))
  for (const w of doc.words) {
    total++
    for (const l of byKey.get(normalizeArabic(w.headword)) ?? []) {
      if (l.headword === w.headword) { merges++; console.log(`  = ${w.headword}  exists (/w/${l.slug}) — will merge`) }
      else { collisions++; console.log(`  ✗ ${w.headword}  would merge into «${l.headword}» (/w/${l.slug}) — rename it`) }
    }
  }
}
console.log(`\n  ${total} headwords: ${collisions} collision${collisions === 1 ? '' : 's'}, ${merges} intended merge${merges === 1 ? '' : 's'}\n`)
process.exit(collisions ? 1 : 0)
