/**
 * Gives every link already on a site the source it came from (#56, R1.2 in
 * docs/REFERENCE.md). Reads every docs/seed/words-*.json and the app's own
 * starter words (server/db/seed-data.ts), lists the site's
 * links through /api/admin/link-sources, matches them (scripts/lib/backfill-sources.ts
 * has the rules), and prints a report. With --commit it files the links; a
 * link that has a source keeps it, so running it twice changes nothing.
 *
 *   npm run backfill-sources -- --url https://lahga.fyi             # dry run, report only
 *   npm run backfill-sources -- --url https://lahga.fyi --commit
 *
 * What each open lexicon really lists comes from its raw data, so a line it
 * lists is credited to it even when an AI file drafted it first:
 *   Maknuune     docs/seed/raw/maknuune-v1.0.1-rows.json (--maknuune; built
 *                from the v1.0.1 TSV, docs/seed/SOURCES.md)
 *   Wiktionary   docs/seed/candidates/wiktionary-all.txt (--wiktionary)
 *   Peace Corps  the pairs in scripts/import-sources/peace-corps-jordan.ts
 * A missing one is reported, and that lexicon falls back to its dialects.
 *
 * The full lists (conflicts, form-only matches, contributors, unknown) go to
 * docs/seed/candidates/backfill-sources-<date>.txt, or --report <file>.
 * Token and --url work as in the import. The seed files are local only, so
 * this runs on the maintainer's machine.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { planBackfill, type Attested, type LiveLink, type SeedFile } from './lib/backfill-sources'
import { maknuuneKeys, peaceCorpsKeys, wiktionaryKeys } from './lib/lexicon-attestations'
import { KNOWN_SOURCES } from '../shared/utils/sources'
import { sampleWords } from '../server/db/seed-data'

const args = process.argv.slice(2)
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i === -1 ? undefined : args[i + 1] }
const commit = args.includes('--commit')
const url = (flag('url') ?? 'http://localhost:3000').replace(/\/$/, '')
const seedDir = resolve(flag('seed') ?? 'docs/seed')
const reportFile = resolve(flag('report') ?? join(seedDir, 'candidates', `backfill-sources-${new Date().toISOString().slice(0, 10)}.txt`))
const BATCH = 5000

function die(message: string): never {
  console.error(`\n  ${message}\n`)
  process.exit(1)
}

async function token(): Promise<string> {
  const given = flag('token') ?? process.env.IMPORT_TOKEN
  if (given) return given
  try {
    const env = await readFile(resolve(process.cwd(), '.env'), 'utf8')
    const line = env.split('\n').find(l => l.trim().startsWith('IMPORT_TOKEN='))
    const value = line?.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')
    if (value) return value
  } catch { /* no .env */ }
  die('No import token. Put IMPORT_TOKEN in .env or pass --token.')
}

const names = (await readdir(seedDir)).filter(n => /^words-.*\.json$/.test(n))
if (!names.length) die(`No words-*.json in ${seedDir}.`)
// The words the app seeds itself with on a first start: the oldest lines of all.
const files: SeedFile[] = [{ name: 'words-00-starter (server/db/seed-data.ts)', words: sampleWords }]
for (const name of names) {
  const doc = JSON.parse(await readFile(join(seedDir, name), 'utf8'))
  files.push({ name, source: Array.isArray(doc) ? undefined : doc.source, words: Array.isArray(doc) ? doc : doc.words })
}

// What each lexicon really lists (lib/lexicon-attestations.ts).
const attested: Attested = new Map()
const lexicons: [string, string, (text: string) => Set<string>][] = [
  [KNOWN_SOURCES.maknuune.slug, flag('maknuune') ?? join(seedDir, 'raw', 'maknuune-v1.0.1-rows.json'), t => maknuuneKeys(JSON.parse(t))],
  [KNOWN_SOURCES.peaceCorpsJordan.slug, 'scripts/import-sources/peace-corps-jordan.ts', peaceCorpsKeys],
  [KNOWN_SOURCES.wiktionary.slug, flag('wiktionary') ?? join(seedDir, 'candidates', 'wiktionary-all.txt'), wiktionaryKeys],
]
const lexiconNotes: string[] = []
for (const [slug, file, read] of lexicons) {
  try {
    const keys = read(await readFile(resolve(file), 'utf8'))
    if (!keys.size) throw new Error('no lines in it')
    attested.set(slug, keys)
    lexiconNotes.push(`  ${slug}: ${keys.size} lines listed (${file})`)
  } catch (e) {
    lexiconNotes.push(`  ${slug}: NOT READ (${file}: ${(e as Error).message.split('\n')[0]}); its files vouch for their dialects instead`)
  }
}

const bearer = await token()
const headers = { 'content-type': 'application/json', authorization: `Bearer ${bearer}` }
const res = await fetch(`${url}/api/admin/link-sources`, { headers })
const text = await res.text()
if (!res.ok) die(`${url} answered ${res.status}: ${text.slice(0, 300)}`)
const { systemUserId, links } = JSON.parse(text) as { systemUserId: number, links: LiveLink[] }

const plan = planBackfill(links, files, systemUserId, attested)

// Send in batches of at most BATCH ids, each batch one request; the dry run
// sends them too, so the site checks every source definition before --commit.
const batches: { source: unknown, ids: number[] }[][] = [[]]
let room = BATCH
for (const { source, ids } of plan.assign.values()) {
  for (let i = 0; i < ids.length;) {
    if (!room) { batches.push([]); room = BATCH }
    const part = ids.slice(i, i + room)
    batches.at(-1)!.push({ source, ids: part })
    i += part.length; room -= part.length
  }
}
let updated = 0, already = 0, missing = 0
const made = new Set<string>()
for (const assignments of batches.filter(b => b.length)) {
  const r = await fetch(`${url}/api/admin/link-sources`, { method: 'POST', headers, body: JSON.stringify({ assignments, dryRun: !commit }) })
  const body = await r.text()
  if (!r.ok) die(`${url} answered ${r.status}: ${body.slice(0, 300)}`)
  const rep = JSON.parse(body) as { updated: number, alreadySourced: number, missing: number, sources: { slug: string, isNew: boolean }[] }
  updated += rep.updated; already += rep.alreadySourced; missing += rep.missing
  for (const s of rep.sources) if (s.isNew) made.add(s.slug)
}

const live = new Set(links.filter(l => l.live).map(l => l.id))
const lines = [
  `Source backfill, ${url}, ${new Date().toISOString()}${commit ? '' : ' (dry run)'}`,
  `${links.length} links (${live.size} live), ${plan.alreadySourced} already had a source; ${files.length} seed files read.`,
  '',
  'Lexicons:',
  ...lexiconNotes,
  '',
  'Per source (links / of them live):',
  ...[...plan.assign.entries()].sort((a, b) => b[1].ids.length - a[1].ids.length)
    .map(([slug, { source, ids }]) => `  ${slug.padEnd(20)} ${String(ids.length).padStart(6)} / ${String(ids.filter(id => live.has(id)).length).padStart(6)}${typeof source === 'object' ? `   ${source.name}${made.has(slug) ? ' (new)' : ''}` : made.has(slug) ? ' (new)' : ''}`),
  '',
  section('Two files with different sources (the earlier one kept)', plan.conflicts),
  section('Credited to a lexicon that lists it, though an earlier file made it', plan.cited),
  section('Matched on dialect and form only (the headword changed since)', plan.formOnly),
  section('Made by a person, in no seed file: contributors', plan.contributors),
  section('Made by the importer, in no seed file as it is now, no lexicon lists it: AI', plan.orphans),
  section('Unknown', plan.unknown),
]
await writeFile(reportFile, lines.join('\n') + '\n')

const perSource = lines.indexOf('Per source (links / of them live):')
console.log(`\n  ${lines[1]}\n`)
for (const l of lexiconNotes) console.log(`  ${l}`)
console.log()
for (const l of lines.slice(perSource + 1, perSource + 1 + plan.assign.size)) console.log(`  ${l}`)
console.log(`\n  credited to a lexicon ${plan.cited.length} · conflicts ${plan.conflicts.length} · form only ${plan.formOnly.length} · contributors ${plan.contributors.length} · in no file, AI ${plan.orphans.length} · unknown ${plan.unknown.length}`)
console.log(`  ${updated} links ${commit ? 'filed' : 'would be filed'}${already ? `, ${already} had a source meanwhile` : ''}${missing ? `, ${missing} gone meanwhile` : ''}.`)
if (made.size) console.log(`  New source rows${commit ? '' : ' (would be made)'}: ${[...made].join(', ')}`)
console.log(`  Full lists: ${reportFile}`)
if (!commit) console.log('\n  Nothing saved. Add --commit to file them.')
console.log()

function section(title: string, list: string[]) {
  return [`${title}: ${list.length}`, ...list.map(l => `  ${l}`), ''].join('\n')
}
