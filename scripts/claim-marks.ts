/**
 * Puts the draft mark where the status rule says it belongs (#57, decisions
 * 13 and 15 in docs/REFERENCE.md): on every AI line nobody confirmed, and off
 * every line from a published lexicon. The rules are in
 * server/api/admin/claim-marks.post.ts; this prints what the site reports.
 *
 *   npm run claim-marks -- --url https://lahga.fyi             # dry run, counts only
 *   npm run claim-marks -- --url https://lahga.fyi --commit
 *
 * Token and --url work as in the import. Running it twice changes nothing.
 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const args = process.argv.slice(2)
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i === -1 ? undefined : args[i + 1] }
const commit = args.includes('--commit')
const url = (flag('url') ?? 'http://localhost:3000').replace(/\/$/, '')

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

type Tally = { all: number, live: number, bySource: Record<string, { all: number, live: number }> }

const res = await fetch(`${url}/api/admin/claim-marks`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${await token()}` },
  body: JSON.stringify({ dryRun: !commit }),
})
const text = await res.text()
if (!res.ok) die(`${url} answered ${res.status}: ${text.slice(0, 300)}`)
const report = JSON.parse(text) as { marked: Tally, cleared: Tally, confirmedKept: number }

const show = (title: string, t: Tally) => {
  console.log(`  ${title}: ${t.all} (${t.live} live)`)
  for (const [slug, n] of Object.entries(t.bySource).sort((a, b) => b[1].all - a[1].all)) {
    console.log(`    ${slug.padEnd(20)} ${String(n.all).padStart(6)} / ${String(n.live).padStart(6)}`)
  }
}
console.log(`\n  Draft marks, ${url}${commit ? '' : ' (dry run)'}\n`)
show(commit ? 'AI lines nobody confirmed, now marked' : 'AI lines nobody confirmed, would be marked', report.marked)
show(commit ? 'Lexicon lines, mark taken off' : 'Lexicon lines, mark would come off', report.cleared)
console.log(`  Live AI lines that stay unmarked, because someone confirmed them: ${report.confirmedKept}`)
if (!commit) console.log('\n  Nothing saved. Add --commit to write it.')
console.log()
