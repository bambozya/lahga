/**
 * The `scope-review` check (#84), run by GitHub Actions on every pull
 * request: fails until the «Scope review» checklist in the description is
 * ticked, by someone with write access, after the latest push. The rule is
 * in scripts/lib/scope-review.ts.
 *
 * Needs GITHUB_TOKEN (read access to pull requests, metadata and actions),
 * GITHUB_REPOSITORY and GITHUB_EVENT_PATH, which Actions provides.
 */
import { appendFileSync, readFileSync } from 'node:fs'
import { judgeScope, WRITE_PERMISSIONS } from './lib/scope-review'

const repo = process.env.GITHUB_REPOSITORY
const token = process.env.GITHUB_TOKEN
const eventPath = process.env.GITHUB_EVENT_PATH
if (!repo || !token || !eventPath) {
  console.error('scope-review runs in GitHub Actions: GITHUB_REPOSITORY, GITHUB_TOKEN and GITHUB_EVENT_PATH must be set.')
  process.exit(2)
}
const [owner, name] = repo.split('/')
const number: number | undefined = JSON.parse(readFileSync(eventPath, 'utf8')).pull_request?.number
if (!number) {
  console.error('scope-review: the event has no pull request.')
  process.exit(2)
}

const headers = { 'authorization': `Bearer ${token}`, 'accept': 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' }

async function gh(path: string): Promise<any | null> {
  const res = await fetch(`https://api.github.com/repos/${repo}${path}`, { headers })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`GitHub API ${path}: ${res.status} ${await res.text()}`)
  return res.json()
}

// The description as it is now, read fresh rather than from the event, with
// who edited it last and when.
const query = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) { body createdAt lastEditedAt editor { login } author { login } headRefOid }
  }
}`
const res = await fetch('https://api.github.com/graphql', { method: 'POST', headers, body: JSON.stringify({ query, variables: { owner, name, number } }) })
const data = await res.json()
const pr = data?.data?.repository?.pullRequest
if (!res.ok || !pr) throw new Error(`GitHub GraphQL: ${res.status} ${JSON.stringify(data?.errors ?? data)}`)

const editor: string | null = (pr.lastEditedAt ? pr.editor?.login : pr.author?.login) ?? null
const editedAt: string = pr.lastEditedAt ?? pr.createdAt
const permission = editor ? (await gh(`/collaborators/${encodeURIComponent(editor)}/permission`))?.permission : null

// When the head commit reached the PR: the first `spec` run GitHub started for it.
const runs = await gh(`/actions/workflows/spec.yml/runs?head_sha=${pr.headRefOid}&event=pull_request&per_page=100`)
const starts: string[] = (runs?.workflow_runs ?? []).map((r: any) => r.created_at).sort()
const pushedAt = starts[0] ?? null

const verdict = judgeScope({ body: pr.body, editor, editorCanWrite: WRITE_PERMISSIONS.includes(permission), editedAt, pushedAt })
const lines = verdict.ok
  ? [`«Scope review» ticked by ${editor} at ${editedAt}, after the latest push (${pushedAt}).`]
  : ['The «Scope review» is not done yet.', ...verdict.reasons]
console.log(lines.join('\n'))
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### scope-review\n\n${lines.join('\n\n')}\n`)
process.exit(verdict.ok ? 0 : 1)
