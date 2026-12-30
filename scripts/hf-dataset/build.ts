/**
 * Builds the folder that is uploaded to Hugging Face as a dataset
 * (docs/DISCOVERY.md, «Publish the dataset where models are trained from»).
 * Nothing is uploaded from here: the folder is dragged into the dataset's
 * «Files» tab, or pushed with the `hf` command.
 *
 *   npm run hf:build                                  # from https://lahga.fyi
 *   npm run hf:build -- --repo lahga/arabic-dialects  # the name the card's code sample uses
 *   npm run hf:build -- --url http://localhost:3000 --out /tmp/hf
 *
 * What it reads: the site's own export, /data/lahga.json, and nothing else.
 * So the dataset can never hold more than the site already publishes, and a
 * new snapshot is this one command.
 *
 * What it writes, into .data/hf-dataset/ unless --out says otherwise:
 *   README.md        the dataset card: card.md beside this file, with the
 *                    counts and the coverage table filled in
 *   entries.jsonl    one dialect form per line (the default table)
 *   examples.jsonl   one example sentence per line, with its gloss in MSA
 *   dialects.jsonl   one variety per line
 *   sources.jsonl    one source per line: a lexicon, a wiki, a language model,
 *                    or the site's contributors; `line_source` points here
 *   lahga.json       the export itself, untouched
 *
 * JSON Lines rather than CSV for the tables: the notes hold commas, quotes and
 * line breaks, and a CSV reader that guesses types turns an empty cell and the
 * word «null» into the same thing.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ExportData } from '../../server/utils/exportData'

const args = process.argv.slice(2)
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i === -1 ? undefined : args[i + 1] }
const url = (flag('url') ?? 'https://lahga.fyi').replace(/\/$/, '')
const out = resolve(flag('out') ?? '.data/hf-dataset')
const repo = flag('repo') ?? 'lahga/arabic-dialects'

function die(message: string): never {
  console.error(`\n  ${message}\n`)
  process.exit(1)
}

const res = await fetch(`${url}/data/lahga.json`).catch(() => undefined)
if (!res?.ok) die(`${url}/data/lahga.json did not answer (${res?.status ?? 'no connection'}).`)
const raw = await res.text()
const data = JSON.parse(raw) as ExportData

// The card tells its reader each form's status and source (#57, #67). An
// export from before those fields existed cannot back that, so nothing is built.
if (!data.meta.statuses || !Array.isArray(data.sources) || data.words.some(w => w.entries.some(e => typeof e.status !== 'string' || typeof e.people !== 'number' || e.line_source === undefined))) {
  die(`The export at ${url} has no status, people or line_source yet. Deploy the current server/utils/exportData.ts first.`)
}

const dialect = new Map(data.dialects.map(d => [d.slug, d]))
const group = (slug: string) => dialect.get(slug)?.parent ?? slug

const entries: Record<string, unknown>[] = []
const examples: Record<string, unknown>[] = []
const perDialect = new Map<string, { forms: number, drafts: number }>()
for (const w of data.words) {
  for (const e of w.entries) {
    const d = dialect.get(e.dialect)
    entries.push({
      headword: w.headword, kind: w.kind, definition: w.definition,
      form: e.form, form_vocalized: e.form_vocalized, pronunciation: e.pronunciation, spellings: e.spellings, dialect: e.dialect, dialect_name: d?.name ?? null, dialect_group: group(e.dialect), language: e.language,
      meaning: e.meaning, notes: e.notes, needs_review: e.needs_review,
      // The line's status and where it came from (#67): the same as on its page.
      status: e.status, people: e.people, line_source: e.line_source, line_url: e.url,
      examples: e.examples.length,
      entry_id: e.id, word_id: w.id, source: w.source,
    })
    for (const x of e.examples) {
      examples.push({
        text: x.text, gloss: x.gloss, form: e.form, headword: w.headword,
        dialect: e.dialect, dialect_group: group(e.dialect), language: e.language, needs_review: e.needs_review, status: e.status,
        example_id: x.id, entry_id: e.id, word_id: w.id, source: w.source,
      })
    }
    const tally = perDialect.get(e.dialect) ?? { forms: 0, drafts: 0 }
    tally.forms++
    if (e.status === 'draft') tally.drafts++
    perDialect.set(e.dialect, tally)
  }
}
const dialects = data.dialects.map(d => ({ ...d, forms: perDialect.get(d.slug)?.forms ?? 0 }))

// Counted here, not taken from meta: the card must agree with the files beside it.
const byStatus = (status: string) => entries.filter(e => e.status === status).length
const drafts = byStatus('draft')
const sources = data.sources
const n = (v: number) => v.toLocaleString('en-US')
const share = (part: number, whole: number) => whole ? `${Math.round(part / whole * 100)}%` : '0%'

// A group first, then the varieties under it, in the site's own order.
const groups = data.dialects.filter(d => !d.parent)
const rows = groups.flatMap(g => [g, ...data.dialects.filter(d => d.parent === g.slug)])
  .filter(d => perDialect.has(d.slug))
  .map((d) => {
    const t = perDialect.get(d.slug)!
    return `| ${d.parent ? '· ' : ''}${d.name} | \`${d.slug}\` | \`${d.language}\` | ${n(t.forms)} | ${n(t.drafts)} |`
  })
const coverage = ['| Variety | `dialect` | `language` | Forms | AI drafts |', '|---|---|---|---:|---:|', ...rows].join('\n')
// How many lines each source gave, for the card's table of sources.
const perSource = new Map<string, number>()
for (const e of entries) if (e.line_source) perSource.set(e.line_source as string, (perSource.get(e.line_source as string) ?? 0) + 1)
const sourceTable = ['| `line_source` | Kind | Name | Lines | Licence |', '|---|---|---|---:|---|',
  ...sources.filter(s => perSource.has(s.slug)).sort((a, b) => perSource.get(b.slug)! - perSource.get(a.slug)!)
    .map(s => `| \`${s.slug}\` | ${s.kind} | ${s.url ? `[${s.name}](${s.url})` : s.name} | ${n(perSource.get(s.slug)!)} | ${s.licence ?? ''} |`)].join('\n')

// The card's `language:` list wants bare ISO 639 codes: «apc-PS» is listed as «apc».
const codes = [...new Set(['ar', ...[...perDialect.keys()].map(s => dialect.get(s)!.language.split('-')[0]!)])]
  .filter(c => /^[a-z]{2,3}$/.test(c))
const size = entries.length < 1_000 ? 'n<1K' : entries.length < 10_000 ? '1K<n<10K' : entries.length < 100_000 ? '10K<n<100K' : '100K<n<1M'

const fill: Record<string, string> = {
  languages: codes.map(c => `- ${c}`).join('\n'),
  size,
  repo,
  site: data.meta.url,
  date: data.meta.generated.slice(0, 10),
  year: data.meta.generated.slice(0, 4),
  words: n(data.words.length),
  entries: n(entries.length),
  examples: n(examples.length),
  dialects: n(perDialect.size),
  drafts: n(drafts),
  drafts_share: share(drafts, entries.length),
  cited: n(byStatus('cited')),
  confirmed: n(byStatus('confirmed')),
  disputed: n(byStatus('disputed')),
  coverage,
  sources: sourceTable,
}
const template = await readFile(resolve(dirname(fileURLToPath(import.meta.url)), 'card.md'), 'utf8')
const card = template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => fill[key] ?? die(`card.md asks for {{${key}}}, which the build does not know.`))

const jsonl = (list: unknown[]) => list.map(r => JSON.stringify(r)).join('\n') + '\n'
await mkdir(out, { recursive: true })
await Promise.all([
  writeFile(resolve(out, 'README.md'), card),
  writeFile(resolve(out, 'entries.jsonl'), jsonl(entries)),
  writeFile(resolve(out, 'examples.jsonl'), jsonl(examples)),
  writeFile(resolve(out, 'dialects.jsonl'), jsonl(dialects)),
  writeFile(resolve(out, 'sources.jsonl'), jsonl(sources)),
  writeFile(resolve(out, 'lahga.json'), raw),
])

console.log(`
  ${out}
    README.md       the card, as of ${fill.date}
    entries.jsonl   ${fill.entries} forms (${fill.drafts} AI drafts, ${fill.cited} cited, ${fill.confirmed} confirmed, ${fill.disputed} disputed)
    examples.jsonl  ${fill.examples} examples
    dialects.jsonl  ${dialects.length} varieties, ${fill.dialects} with forms
    sources.jsonl   ${sources.length} sources
    lahga.json      ${fill.words} words

  Upload: huggingface.co/datasets/${repo} → Files → Add file → Upload files, all six.
`)
