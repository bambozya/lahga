/**
 * The spec review (#80), run by GitHub Actions on every pull request: reads
 * the spec the PR names, the description and the diff, asks Claude whether
 * the change stays within its spec, and keeps one comment on the PR with the
 * answer. Advisory: it always exits 0 once it has run, and it never reads or
 * runs the pull request's code, only its text from the API. The rules and
 * the comment are in scripts/lib/spec-review.ts.
 *
 * Needs GITHUB_TOKEN (pull requests and issues: write, to comment),
 * GITHUB_REPOSITORY, and ANTHROPIC_API_KEY (a repository secret). The PR is
 * PR_NUMBER when set (a run by hand, for pull requests from forks, which get
 * no secrets), otherwise the one in GITHUB_EVENT_PATH.
 */
import { appendFileSync, readFileSync } from 'node:fs'
import Anthropic from '@anthropic-ai/sdk'
import { prRefs } from './lib/spec-check'
import { buildDiff, buildPrompt, MARKER, MAX_SPECS, parseReview, renderComment, REVIEW_SCHEMA, SYSTEM, type ChangedFile, type Spec } from './lib/spec-review'

const MODEL = 'claude-opus-5-6'

const repo = process.env.GITHUB_REPOSITORY
const token = process.env.GITHUB_TOKEN
if (!repo || !token) {
  console.error('spec-review runs in GitHub Actions: GITHUB_REPOSITORY and GITHUB_TOKEN must be set.')
  process.exit(2)
}

function note(text: string) {
  console.log(text)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### spec review\n\n${text}\n`)
}

async function gh(path: string, init: RequestInit = {}): Promise<any | null> {
  const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    ...init,
    headers: { 'authorization': `Bearer ${token}`, 'accept': 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', ...init.headers },
  })
  if (res.status === 404 || res.status === 410) return null
  if (!res.ok) throw new Error(`GitHub API ${path}: ${res.status} ${await res.text()}`)
  return res.status === 204 ? {} : res.json()
}

const fromEnv = Number(process.env.PR_NUMBER)
const number = Number.isInteger(fromEnv) && fromEnv > 0
  ? fromEnv
  : JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH ?? '/dev/null', 'utf8') || '{}').pull_request?.number
if (!number) {
  console.error('spec-review: no pull request number (PR_NUMBER or a pull_request event).')
  process.exit(2)
}

const pr = await gh(`/pulls/${number}`)
if (!pr) {
  note(`Pull request #${number} was not found.`)
  process.exit(0)
}

// The specs the description names. Which of them are open specs is the
// `spec` check's job; here a spec is any issue labelled `spec`.
const specs: Spec[] = []
for (const n of prRefs(pr.body)) {
  if (specs.length >= MAX_SPECS) break
  const it = await gh(`/issues/${n}`)
  if (!it || it.pull_request) continue
  if (!it.labels.some((l: any) => (l.name ?? l) === 'spec')) continue
  specs.push({ number: n, title: it.title, body: it.body ?? '' })
}
if (!specs.length) {
  note(`#${number} names no spec, so there is nothing to review it against. The \`spec\` check reports that.`)
  process.exit(0)
}

if (!process.env.ANTHROPIC_API_KEY) {
  note('No ANTHROPIC_API_KEY, so no review. A pull request from a fork gets no secrets: run the review by hand (Actions → Spec review → Run workflow, with the PR number).')
  process.exit(0)
}

const files: ChangedFile[] = []
for (let page = 1; page <= 30; page++) {
  const batch = await gh(`/pulls/${number}/files?per_page=100&page=${page}`)
  if (!batch) break
  files.push(...batch)
  if (batch.length < 100) break
}
const diff = buildDiff(files)

const client = new Anthropic()
let review
try {
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 32000,
    betas: ['server-side-fallback-2026-07-01'],
    // If a safety classifier declines, the API reruns the request on a fallback model.
    fallbacks: 'default',
    thinking: { type: 'adaptive' },
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: REVIEW_SCHEMA as any } },
    system: SYSTEM,
    messages: [{ role: 'user', content: buildPrompt({ number, title: pr.title, body: pr.body ?? '' }, specs, diff) }],
  })
  const message = await stream.finalMessage()
  const u = message.usage
  console.log(`model ${message.model}, stop ${message.stop_reason}, input ${u.input_tokens}, output ${u.output_tokens}`)
  if (message.stop_reason !== 'end_turn') throw new Error(`the model stopped with «${message.stop_reason}»`)
  const text = message.content.filter(b => b.type === 'text').at(-1)
  if (!text || text.type !== 'text') throw new Error('the reply has no text')
  review = { value: parseReview(JSON.parse(text.text)), model: message.model }
} catch (err) {
  // Advisory: a failed review is reported, and the pull request goes on.
  note(`The review could not be made: ${err instanceof Error ? err.message : String(err)}. Rerun the job, or review by hand.`)
  process.exit(0)
}

const runUrl = process.env.GITHUB_RUN_ID ? `https://github.com/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}` : undefined
const body = renderComment(review.value, { sha: pr.head.sha, model: review.model, specs: specs.map(s => s.number), omitted: diff.omitted, runUrl })

// One comment per pull request: edit the review's own comment if it has one.
let existing: any = null
for (let page = 1; page <= 10 && !existing; page++) {
  const batch = await gh(`/issues/${number}/comments?per_page=100&page=${page}`)
  if (!batch?.length) break
  existing = batch.find((c: any) => c.user?.type === 'Bot' && c.body?.startsWith(MARKER)) ?? null
  if (batch.length < 100) break
}
const json = { method: existing ? 'PATCH' : 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body }) }
await gh(existing ? `/issues/comments/${existing.id}` : `/issues/${number}/comments`, json)

note(`${existing ? 'Updated' : 'Posted'} the review on #${number}: ${review.value.verdict === 'within_scope' ? 'within scope' : `${review.value.findings.length} finding(s)`}.`)
