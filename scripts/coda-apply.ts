/**
 * Writes the spellings the model reviewer accepted (#46) to the site: every
 * «ok» and «other» in docs/seed/coda/verdicts.json not written yet. The rules
 * are in shared/utils/coda.ts (planCodaChange) and
 * server/api/admin/coda-apply.post.ts: only entries whose every live line is
 * still an AI draft change, the line stays a draft, and the old spelling goes
 * under «كتابات أخرى». What the site refuses is listed with the reason, for a
 * person.
 *
 *   npm run coda:apply -- --url https://lahga.fyi             # dry run, nothing saved
 *   npm run coda:apply -- --url https://lahga.fyi --commit
 *
 * Token and --url work as in the import. With --commit each answer is stamped
 * in verdicts.json (`applied` or `skipped`), so a second run sends only what
 * is new.
 */
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { CODA_SKIP_LABELS, type CodaChange, type CodaSkip } from '../shared/utils/coda'
import { codaKey, type CodaVerdictRow } from './lib/coda-review'

const args = process.argv.slice(2)
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i === -1 ? undefined : args[i + 1] }
const commit = args.includes('--commit')
const url = (flag('url') ?? 'http://localhost:3000').replace(/\/$/, '')
const verdictsFile = resolve('docs/seed/coda/verdicts.json')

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

if (!existsSync(verdictsFile)) die('No docs/seed/coda/verdicts.json yet: run `npm run coda:flags -- batch`, then import the answers.')
const verdicts = JSON.parse(await readFile(verdictsFile, 'utf8')) as Record<string, CodaVerdictRow>
const waiting = Object.values(verdicts).filter(v => (v.verdict === 'ok' || v.verdict === 'other') && v.to && !v.applied && !v.skipped)
if (!waiting.length) die('Nothing to write: no accepted spelling is waiting.')

type Report = { applied: (CodaChange & { formVocalized: string | null })[], skipped: (CodaChange & { reason: CodaSkip })[] }
const auth = await token()
const applied: Report['applied'] = []
const skipped: Report['skipped'] = []
const byChange = new Map<string, CodaVerdictRow>()
for (let i = 0; i < waiting.length; i += 200) {
  const chunk = waiting.slice(i, i + 200)
  const changes = chunk.map(v => ({ entryId: v.entry_id, from: v.form, to: v.to! }))
  for (const v of chunk) byChange.set(`${v.entry_id}|${v.form}|${v.to}`, v)
  const res = await fetch(`${url}/api/admin/coda-apply`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${auth}` },
    body: JSON.stringify({ dryRun: !commit, changes }),
  })
  const text = await res.text()
  if (!res.ok) die(`${url} answered ${res.status}: ${text.slice(0, 300)}`)
  const report = JSON.parse(text) as Report
  applied.push(...report.applied)
  skipped.push(...report.skipped)
}

const rowOf = (c: CodaChange) => byChange.get(`${c.entryId}|${c.from}|${c.to}`)
console.log(`\n  Spelling changes, ${url}${commit ? '' : ' (dry run)'}\n`)
console.log(`  ${commit ? 'Written' : 'Would be written'}: ${applied.length}`)
for (const c of applied.slice(0, commit ? 0 : 15)) {
  const v = rowOf(c)
  console.log(`    ${v?.dialect.padEnd(12) ?? ''} ${c.from} → ${c.to}${c.formVocalized ? ` (${c.formVocalized})` : ''} · ${v?.headword ?? ''}`)
}
if (!commit && applied.length > 15) console.log(`    … and ${applied.length - 15} more`)

const byReason = new Map<CodaSkip, Report['skipped']>()
for (const s of skipped) (byReason.get(s.reason) ?? byReason.set(s.reason, []).get(s.reason)!).push(s)
console.log(`  Left for a person: ${skipped.length}`)
for (const [reason, list] of byReason) {
  console.log(`    ${String(list.length).padStart(4)}  ${CODA_SKIP_LABELS[reason]}`)
  for (const s of list.slice(0, 5)) console.log(`          ${rowOf(s)?.dialect ?? ''} ${s.from} → ${s.to} · ${rowOf(s)?.headword ?? ''}`)
}

if (commit) {
  const at = new Date().toISOString().slice(0, 10)
  for (const c of applied) { const v = rowOf(c); if (v) verdicts[codaKey(v)] = { ...v, applied: at } }
  // A stale answer («changed»: a second flag on an entry written in this run, or a form someone
  // edited) is stamped too: the next `coda:flags -- batch` asks about the form as it is now.
  for (const s of skipped) { const v = rowOf(s); if (v) verdicts[codaKey(v)] = { ...v, skipped: s.reason } }
  await writeFile(verdictsFile, JSON.stringify(verdicts, null, 1) + '\n')
  console.log(`\n  verdicts.json stamped. Run \`npm run coda:flags\` again to see what is left.`)
}
else console.log('\n  Nothing saved. Add --commit to write it.')
console.log()
