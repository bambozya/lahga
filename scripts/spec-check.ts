/**
 * The `spec` check (#78), run by GitHub Actions: on a pull request it reads
 * the description, on a push to main the commit messages, looks the numbers
 * up on GitHub and fails unless the change names a spec. The rule itself is
 * in scripts/lib/spec-check.ts.
 *
 * Needs GITHUB_TOKEN (read access to issues and pull requests is enough, so
 * pull requests from forks are checked too), GITHUB_REPOSITORY,
 * GITHUB_EVENT_NAME and GITHUB_EVENT_PATH, which Actions provides.
 */
import { appendFileSync, readFileSync } from 'node:fs'
import { commitRefs, judge, prRefs, type Found, type Issue, type Missing } from './lib/spec-check'

const repo = process.env.GITHUB_REPOSITORY
const token = process.env.GITHUB_TOKEN
const eventName = process.env.GITHUB_EVENT_NAME
const eventPath = process.env.GITHUB_EVENT_PATH
if (!repo || !token || !eventName || !eventPath) {
  console.error('spec-check runs in GitHub Actions: GITHUB_REPOSITORY, GITHUB_TOKEN, GITHUB_EVENT_NAME and GITHUB_EVENT_PATH must be set.')
  process.exit(2)
}
const event = JSON.parse(readFileSync(eventPath, 'utf8'))

async function gh(path: string): Promise<any | null> {
  const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    headers: { 'authorization': `Bearer ${token}`, 'accept': 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
  })
  if (res.status === 404 || res.status === 410) return null
  if (!res.ok) throw new Error(`GitHub API ${path}: ${res.status} ${await res.text()}`)
  return res.json()
}

async function issue(n: number): Promise<Issue | Missing | { number: number, kind: 'pr-ref' }> {
  const it = await gh(`/issues/${n}`)
  if (!it) return { number: n, kind: 'missing' }
  if (it.pull_request) return { number: n, kind: 'pr-ref' }
  const labels: string[] = it.labels.map((l: any) => l.name ?? l)
  return { number: n, kind: 'issue', open: it.state === 'open', spec: labels.includes('spec'), docsOnly: labels.includes('docs-only') }
}

async function lookup(n: number): Promise<Found> {
  const it = await issue(n)
  if (it.kind !== 'pr-ref') return it
  const pr = await gh(`/pulls/${n}`)
  const names: (Issue | Missing)[] = []
  for (const m of prRefs(pr?.body)) {
    const ref = await issue(m)
    if (ref.kind !== 'pr-ref') names.push(ref)
  }
  return { number: n, kind: 'pr', merged: !!pr?.merged, names }
}

/** Every file a pull request touches, the old name of a renamed file included. */
async function prFiles(n: number): Promise<string[] | null> {
  const files: string[] = []
  for (let page = 1; page <= 30; page++) {
    const batch = await gh(`/pulls/${n}/files?per_page=100&page=${page}`)
    if (!batch) return null
    for (const f of batch) files.push(f.filename, ...(f.previous_filename ? [f.previous_filename] : []))
    if (batch.length < 100) return files
  }
  return null // over 3,000 files: GitHub stops listing them
}

let mode: 'pr' | 'push'
let numbers: number[]
// The files are only looked up when a docs-only spec is named.
let files: () => Promise<string[] | null>
if (eventName === 'pull_request' || eventName === 'pull_request_target') {
  mode = 'pr'
  numbers = prRefs(event.pull_request?.body)
  files = () => prFiles(event.pull_request.number)
} else if (eventName === 'push') {
  mode = 'push'
  files = async () => (event.commits ?? []).flatMap((c: any) => [...(c.added ?? []), ...(c.modified ?? []), ...(c.removed ?? [])])
  const messages: string[] = (event.commits ?? []).map((c: any) => c.message)
  if (event.head_commit?.message) messages.push(event.head_commit.message)
  numbers = [...new Set(messages.flatMap(commitRefs))]
  // A rebase merge keeps the branch's own messages, so also ask GitHub which
  // pull requests the head commit belongs to.
  const sha = event.after ?? event.head_commit?.id
  if (sha) for (const pr of (await gh(`/commits/${sha}/pulls`)) ?? []) if (!numbers.includes(pr.number)) numbers.push(pr.number)
} else {
  console.error(`spec-check: no rule for the event «${eventName}».`)
  process.exit(2)
}

const found: Found[] = []
for (const n of numbers) found.push(await lookup(n))
const needsFiles = found.some(f => f.kind === 'issue' && f.open && f.spec && f.docsOnly)
const verdict = judge(mode, found, needsFiles ? await files() : null)

const lines = verdict.ok
  ? [`Names spec #${verdict.spec}.`]
  : ['This change is not covered by an open spec.', ...verdict.reasons]
console.log(lines.join('\n'))
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### spec\n\n${lines.join('\n\n')}\n`)
process.exit(verdict.ok ? 0 : 1)
