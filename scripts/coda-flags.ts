/**
 * The review pass behind the spelling house style (#46, /spelling): every form
 * on the site that breaks one of the CODA* rules shared/utils/coda.ts can
 * check, with the spelling the rule would want and why.
 *
 *   npm run coda:flags                               # the report, from https://lahga.fyi
 *   npm run coda:flags -- --dialect gulf             # one dialect
 *   npm run coda:flags -- --url http://localhost:3000 --out /tmp/flags
 *   npm run coda:flags -- batch [--size 40]          # draft flags into batches for the model reviewer
 *   npm run coda:flags -- import docs/seed/coda/batch-01.answers.txt
 *
 * report  reads the site's own export, /data/lahga.json, and writes into
 *         .data/ (or --out): coda-flags.json, one object per flag, and
 *         coda-flags.md, the same as a list in two parts: flags on AI drafts
 *         (for the model reviewer) and flags on a cited or confirmed line
 *         (for a person, on the word page). Forms on the keep list are left out.
 * batch   writes every draft flag not yet answered or sent out into
 *         docs/seed/coda/batch-NN.txt (to paste into the reviewer, with
 *         docs/seed/chatgpt/CODA-REVIEWER.md as its brief) and batch-NN.json
 *         (what each numbered line is). An entry with a line that is not a
 *         draft never goes into a batch.
 * import  reads the reviewer's answer file, stores every answer in
 *         docs/seed/coda/verdicts.json and adds each «keep» to
 *         scripts/lib/coda-keep.json, the list the report skips. Nothing here
 *         touches the site: `npm run coda:apply` writes the accepted spellings.
 */
import { existsSync, readdirSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import type { ExportData } from '../server/utils/exportData'
import { codaFlags, CODA_RULE_LABELS, CODA_SKIP_LABELS, type CodaRule, type CodaSkip } from '../shared/utils/coda'
import { batchText, codaKey, isKept, parseCodaAnswers, type CodaItem, type CodaKeep, type CodaVerdictRow } from './lib/coda-review'

const args = process.argv.slice(2)
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i === -1 ? undefined : args[i + 1] }
const command = args[0] === 'batch' || args[0] === 'import' ? args[0] : 'report'
const url = (flag('url') ?? 'https://lahga.fyi').replace(/\/$/, '')
const out = resolve(flag('out') ?? '.data')
const only = flag('dialect')
const dir = resolve('docs/seed/coda')
const verdictsFile = resolve(dir, 'verdicts.json')
const keepFile = resolve('scripts/lib/coda-keep.json')

function die(message: string): never {
  console.error(`\n  ${message}\n`)
  process.exit(1)
}

const readJson = async <T>(file: string, empty: T): Promise<T> => existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) as T : empty

type Row = CodaItem & { word_id: number, dialect_name: string, suggestion: string, needs_review: boolean, source: string, for_person: boolean, note: string | null }

/** Every flag on the site now, the keep list left out. */
async function flagsOnSite() {
  const res = await fetch(`${url}/data/lahga.json`).catch(() => undefined)
  if (!res?.ok) die(`${url}/data/lahga.json did not answer (${res?.status ?? 'no connection'}).`)
  const data = await res.json() as ExportData
  const names = new Map(data.dialects.map(d => [d.slug, d.name]))
  const keep = await readJson<CodaKeep[]>(keepFile, [])
  const verdicts = await readJson<Record<string, CodaVerdictRow>>(verdictsFile, {})

  const rows: Row[] = []
  let kept = 0
  // An entry can sit under several words; one line there that is not a draft makes it a person's call.
  const notDraft = new Set<number>()
  for (const w of data.words) for (const e of w.entries) if (!e.needs_review) notDraft.add(e.id)
  for (const w of data.words) {
    const forms = w.entries.map(e => e.form)
    for (const e of w.entries) {
      if (only && e.dialect !== only) continue
      for (const f of codaFlags(e.form, { headword: w.headword, forms })) {
        if (!f.suggestion) continue
        if (isKept(keep, { dialect: e.dialect, rule: f.rule, form: e.form })) { kept++; continue }
        // What the reviewer said, if it was asked: an answer the site refused goes to a person, with why.
        const v = verdicts[codaKey({ entry_id: e.id, rule: f.rule, form: e.form })]
        const refused = v?.skipped && v.skipped !== 'changed' ? v.skipped as CodaSkip : null
        rows.push({
          entry_id: e.id, word_id: w.id, headword: w.headword, dialect: e.dialect, dialect_name: names.get(e.dialect) ?? e.dialect,
          form: e.form, rule: f.rule, suggestion: f.suggestion, evidence: f.evidence, needs_review: e.needs_review,
          source: w.source, for_person: notDraft.has(e.id) || !!refused,
          note: refused ? `${v!.to}: ${CODA_SKIP_LABELS[refused]}` : v?.verdict === 'unsure' ? `reviewer unsure${v.why ? `: ${v.why}` : ''}` : null,
        })
      }
    }
  }
  const total = data.words.reduce((n, w) => n + w.entries.filter(e => !only || e.dialect === only).length, 0)
  return { rows, kept, total, generated: data.meta.generated }
}

const countOf = (rows: Row[]) => `${rows.length} flags on ${new Set(rows.map(r => r.entry_id)).size} forms`

async function report() {
  const { rows, kept, total, generated } = await flagsOnSite()
  const part = (title: string, intro: string, list: Row[]) => {
    const byRule = new Map<CodaRule, Row[]>()
    for (const r of list) (byRule.get(r.rule) ?? byRule.set(r.rule, []).get(r.rule)!).push(r)
    return [
      `## ${title}: ${countOf(list)}`,
      ``,
      intro,
      ``,
      ...[...byRule.entries()].flatMap(([rule, ruleRows]) => {
        const byDialect = new Map<string, Row[]>()
        for (const r of ruleRows) (byDialect.get(r.dialect_name) ?? byDialect.set(r.dialect_name, []).get(r.dialect_name)!).push(r)
        return [
          `### ${CODA_RULE_LABELS[rule]} (${ruleRows.length})`,
          ``,
          ...[...byDialect.entries()].flatMap(([dialect, items]) => [
            `#### ${dialect} (${items.length})`,
            ``,
            ...items.map(r => `- ${r.form} → ${r.suggestion}${r.evidence ? ` (كما في «${r.evidence}»)` : ''} · ${r.headword}${r.needs_review ? ' · draft' : ''}${r.note ? ` · ${r.note}` : ''} · ${r.source}`),
            ``,
          ]),
        ]
      }),
    ]
  }
  const person = rows.filter(r => r.for_person)
  const drafts = rows.filter(r => !r.for_person)
  const md = [
    `# Spelling flags (CODA*, /spelling)`,
    ``,
    `From ${url}/data/lahga.json as of ${generated.slice(0, 10)}${only ? `, dialect ${only}` : ''}: ${rows.length} flags on ${new Set(rows.map(r => r.entry_id)).size} of ${total} forms${kept ? `; ${kept} more kept on purpose (scripts/lib/coda-keep.json)` : ''}.`,
    `A flag is a lead, never an automatic change.`,
    ``,
    ...part('For a person', 'A line on these forms is cited or confirmed. Settle each on its word page: change the form to the house-style spelling and put the old one under «كتابات أخرى» if people write it; or leave it and add it to the keep list with the reason.', person),
    ...part('For the model reviewer', 'Every line on these forms is an AI draft. `npm run coda:flags -- batch` sends them to the reviewer; `npm run coda:apply` writes what it accepts.', drafts),
  ]

  await mkdir(out, { recursive: true })
  await Promise.all([
    writeFile(resolve(out, 'coda-flags.json'), JSON.stringify(rows, null, 2) + '\n'),
    writeFile(resolve(out, 'coda-flags.md'), md.join('\n')),
  ])
  const byRule = new Map<CodaRule, number>()
  for (const r of rows) byRule.set(r.rule, (byRule.get(r.rule) ?? 0) + 1)
  console.log(`
  ${rows.length} flags on ${new Set(rows.map(r => r.entry_id)).size} of ${total} forms${only ? ` (${only})` : ''}${kept ? `, ${kept} kept on purpose` : ''}:
${[...byRule.entries()].map(([rule, n]) => `    ${String(n).padStart(6)}  ${CODA_RULE_LABELS[rule]}`).join('\n')}

    ${countOf(drafts)} for the model reviewer
    ${countOf(person)} for a person

  ${resolve(out, 'coda-flags.md')}
  ${resolve(out, 'coda-flags.json')}
`)
}

/** The batch files already written, in order, with what each line is. */
async function batches() {
  if (!existsSync(dir)) return []
  const names = readdirSync(dir).filter(n => /^batch-\d+\.json$/.test(n)).sort()
  return Promise.all(names.map(async n => ({ name: basename(n, '.json'), items: JSON.parse(await readFile(resolve(dir, n), 'utf8')) as CodaItem[] })))
}

async function batch() {
  const size = Number(flag('size') ?? 40)
  if (!Number.isInteger(size) || size < 1) die('--size must be a whole number.')
  const { rows } = await flagsOnSite()
  const verdicts = await readJson<Record<string, CodaVerdictRow>>(verdictsFile, {})
  const sent = await batches()
  const done = new Set([...Object.keys(verdicts), ...sent.flatMap(b => b.items.map(codaKey))])

  const seen = new Set<string>()
  const todo: CodaItem[] = []
  for (const r of rows) {
    const k = codaKey(r)
    if (r.for_person || done.has(k) || seen.has(k)) continue
    seen.add(k)
    todo.push({ entry_id: r.entry_id, dialect: r.dialect, headword: r.headword, form: r.form, rule: r.rule, suggestion: r.suggestion, evidence: r.evidence })
  }
  if (!todo.length) die('No draft flag is waiting: every one is answered or in a batch already.')
  todo.sort((a, b) => a.dialect.localeCompare(b.dialect) || a.rule.localeCompare(b.rule) || a.headword.localeCompare(b.headword, 'ar'))

  await mkdir(dir, { recursive: true })
  const written: string[] = []
  for (let i = 0; i < todo.length; i += size) {
    const name = `batch-${String(sent.length + written.length + 1).padStart(2, '0')}`
    const items = todo.slice(i, i + size)
    await writeFile(resolve(dir, `${name}.txt`), batchText(name, items))
    await writeFile(resolve(dir, `${name}.json`), JSON.stringify(items, null, 1) + '\n')
    written.push(`${name}.txt (${items.length})`)
  }
  console.log(`
  ✓ ${todo.length} draft flags in ${written.length} batches, in ${dir}:
    ${written.join('\n    ')}

  Paste each to the reviewer with docs/seed/chatgpt/CODA-REVIEWER.md as its brief,
  save its answer next to it as batch-NN.answers.txt, then
    npm run coda:flags -- import docs/seed/coda/batch-NN.answers.txt
`)
}

async function importAnswers() {
  const answers = args[1] ?? die('Which answer file? npm run coda:flags -- import docs/seed/coda/batch-01.answers.txt')
  const name = basename(answers).replace(/\.answers\.txt$/, '')
  const itemsFile = resolve(dir, `${name}.json`)
  if (!existsSync(itemsFile)) die(`No ${name}.json in ${dir} for this answer file.`)
  const items = JSON.parse(await readFile(itemsFile, 'utf8')) as CodaItem[]
  const { answers: parsed, problems } = parseCodaAnswers(await readFile(resolve(answers), 'utf8'), items)

  const verdicts = await readJson<Record<string, CodaVerdictRow>>(verdictsFile, {})
  const keep = await readJson<CodaKeep[]>(keepFile, [])
  const at = new Date().toISOString().slice(0, 10)
  const tally: Record<string, number> = {}
  let keptNew = 0
  for (const [n, a] of parsed) {
    const item = items[n - 1]!
    verdicts[codaKey(item)] = { ...item, ...a, batch: name, at }
    tally[a.verdict] = (tally[a.verdict] ?? 0) + 1
    if (a.verdict === 'keep' && !isKept(keep, item)) {
      keep.push({ dialect: item.dialect, form: item.form, rule: item.rule, why: a.why ?? 'the model reviewer kept it', at })
      keptNew++
    }
  }
  await writeFile(verdictsFile, JSON.stringify(verdicts, null, 1) + '\n')
  keep.sort((a, b) => a.dialect.localeCompare(b.dialect) || a.form.localeCompare(b.form, 'ar'))
  await writeFile(keepFile, JSON.stringify(keep, null, 1) + '\n')

  const missing = items.map((_, i) => i + 1).filter(n => !parsed.has(n))
  console.log(`\n  ✓ ${parsed.size} answers from ${basename(answers)}: ${Object.entries(tally).map(([v, n]) => `${n} ${v}`).join(', ')}`)
  if (keptNew) console.log(`  ${keptNew} added to scripts/lib/coda-keep.json`)
  if (missing.length) console.log(`  ${missing.length} lines have no usable answer: ${missing.join(', ')}`)
  for (const p of problems) console.log(`  ? ${p}`)
  console.log(`\n  Next: npm run coda:apply -- --url https://lahga.fyi   (a dry run)\n`)
}

if (command === 'batch') await batch()
else if (command === 'import') await importAnswers()
else await report()
