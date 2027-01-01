/**
 * Writes the definitions a person has checked (#22) to the site: every ticked
 * line in the drafts file (format in scripts/lib/definition-drafts.ts). The
 * rules are in server/api/admin/definitions.post.ts: only an empty definition
 * is filled, each write is a revision, and what the site refuses comes back
 * with the reason.
 *
 *   npm run definitions:apply -- docs/seed/definitions-drafts.md --url https://lahga.fyi            # dry run
 *   npm run definitions:apply -- docs/seed/definitions-drafts.md --url https://lahga.fyi --commit
 *
 * Token and --url work as in coda:apply.
 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseDefinitionDrafts } from './lib/definition-drafts'

const args = process.argv.slice(2)
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i === -1 ? undefined : args[i + 1] }
const commit = args.includes('--commit')
const url = (flag('url') ?? 'http://localhost:3000').replace(/\/$/, '')
const file = args.find(a => a.endsWith('.md'))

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

if (!file) die('Which file? npm run definitions:apply -- docs/seed/definitions-drafts.md --url https://lahga.fyi')
const { ticked, open, dropped } = parseDefinitionDrafts(await readFile(resolve(file), 'utf8'))
console.log(`\n  ${file}: ${ticked.length} ticked, ${open} not yet checked, ${dropped} dropped`)
if (!ticked.length) die('Nothing ticked: tick «[x]» the definitions that are right.')

type Report = {
  written: { wordId: number, headword: string, definition: string }[]
  skipped: { wordId: number, headword: string | null, reason: string }[]
}
const REASONS: Record<string, string> = {
  'gone': 'the word is hidden, deleted or merged',
  'has-one': 'the word has a definition already',
  'invalid': 'not Arabic script, empty, or over 600 characters',
  'echo': 'it only repeats the headword',
  'twice': 'the same word twice in the file',
}

const auth = await token()
const written: Report['written'] = []
const skipped: Report['skipped'] = []
for (let i = 0; i < ticked.length; i += 500) {
  const items = ticked.slice(i, i + 500).map(d => ({ wordId: d.wordId, definition: d.definition }))
  const res = await fetch(`${url}/api/admin/definitions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${auth}` },
    body: JSON.stringify({ dryRun: !commit, items }),
  })
  const text = await res.text()
  if (!res.ok) die(`${url} answered ${res.status}: ${text.slice(0, 300)}`)
  const report = JSON.parse(text) as Report
  written.push(...report.written)
  skipped.push(...report.skipped)
}

// The id is what the site goes by; a headword that differs means the file and the site disagree about the word.
const byId = new Map(ticked.map(d => [d.wordId, d.headword]))
const mismatched = written.filter(w => byId.get(w.wordId) !== w.headword)

console.log(`\n  Definitions, ${url}${commit ? '' : ' (dry run)'}\n`)
console.log(`  ${commit ? 'Written' : 'Would be written'}: ${written.length}`)
for (const w of written.slice(0, commit ? 0 : 10)) console.log(`    ${w.headword} — ${w.definition}`)
if (!commit && written.length > 10) console.log(`    … and ${written.length - 10} more`)
if (mismatched.length) {
  console.log(`\n  ⚠ ${mismatched.length} ids name a different headword on the site than in the file:`)
  for (const w of mismatched) console.log(`    ${w.wordId}: file «${byId.get(w.wordId)}», site «${w.headword}»`)
}
console.log(`  Skipped: ${skipped.length}`)
for (const s of skipped) console.log(`    ${s.headword ?? `#${s.wordId}`}: ${REASONS[s.reason] ?? s.reason}`)
console.log(commit ? '' : '\n  Nothing saved. Add --commit to write it.\n')
