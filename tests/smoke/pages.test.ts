import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * Boots the built app (`npm run build` first) on a fresh embedded database and
 * fetches the pages a visitor lands on (docs/ROADMAP.md A6). The database
 * lives in a throwaway folder: the app keeps PGlite and looks for its
 * migrations relative to the working directory, so starting it from an empty
 * folder that links to drizzle/ gives it a clean database every run, seeded
 * with the dialect tree and the sample words of server/db/seed-data.ts.
 */
const root = resolve(__dirname, '../..')
const entry = join(root, '.output/server/index.mjs')

const admin = { email: 'smoke@lahga.test', password: 'smoke-test-password' }
let server: ChildProcess
let base = ''
let workdir = ''
let output = ''

const freePort = () => new Promise<number>((done) => {
  const s = createServer().listen(0, () => {
    const { port } = s.address() as { port: number }
    s.close(() => done(port))
  })
})

beforeAll(async () => {
  if (!existsSync(entry)) throw new Error('No build found: run `npm run build` before `npm run test:smoke`.')
  workdir = mkdtempSync(join(tmpdir(), 'lahga-smoke-'))
  symlinkSync(join(root, 'drizzle'), join(workdir, 'drizzle'))
  const port = await freePort()
  base = `http://127.0.0.1:${port}`

  const env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: '127.0.0.1', NUXT_SESSION_PASSWORD: 'smoke-test-session-password-of-at-least-32-chars' }
  env.DEV_ADMIN_EMAIL = admin.email
  env.DEV_ADMIN_PASSWORD = admin.password
  delete env.DATABASE_URL
  server = spawn(process.execPath, [entry], { cwd: workdir, env })
  server.stdout?.on('data', d => (output += d))
  server.stderr?.on('data', d => (output += d))

  // Migrations and the seed run on the first request, so allow them time.
  const deadline = Date.now() + 90_000
  while (Date.now() < deadline) {
    const ok = await fetch(`${base}/api/health`).then(r => r.ok, () => false)
    if (ok) return
    await new Promise(r => setTimeout(r, 500))
  }
  throw new Error(`The app did not become healthy within 90 s. Its output:\n${output}`)
}, 120_000)

afterAll(() => {
  server?.kill('SIGINT')
  if (workdir) rmSync(workdir, { recursive: true, force: true })
})

describe('the built app', () => {
  it('serves the pages a visitor lands on', async () => {
    const words = await (await fetch(`${base}/api/words?limit=1`)).json() as { slug: string }[]
    expect(words.length, 'the seed should give the dictionary at least one word').toBeGreaterThan(0)

    const pages = ['/', '/about', '/dialects', '/d/egyptian', `/w/${encodeURIComponent(words[0]!.slug)}`, '/daily', '/data', '/api']
    for (const path of pages) {
      const res = await fetch(base + path)
      const html = await res.text()
      expect(res.status, `${decodeURIComponent(path)} answered ${res.status}`).toBe(200)
      expect(html, `${decodeURIComponent(path)} rendered no heading`).toContain('<h1')
    }
    // The read API's page (#67): a page, not an API route, and found from /data and llms.txt.
    expect(await (await fetch(`${base}/api`)).text()).toContain('/api/words/&lt;slug&gt;')
    expect(await (await fetch(`${base}/data`)).text()).toContain('href="/api"')
    expect(await (await fetch(`${base}/llms.txt`)).text()).toMatch(/\[واجهة القراءة\]\(\S+\/api\)/)
    // The sitemap lists the hub pages only (#71): no word, form or past-puzzle pages.
    const sitemap = await (await fetch(`${base}/sitemap.xml`)).text()
    expect(sitemap).toContain('/d/egyptian</loc>')
    expect(sitemap).not.toMatch(/\/(w|f)\/|\/daily\/\d/)
  }, 60_000)

  it('takes a line from the export to the right place on the word page', async () => {
    const data = await (await fetch(`${base}/data/lahga.json`)).json() as {
      words: { id: number, slug: string, entries: { id: number, url: string }[] }[]
    }
    const word = data.words.find(w => w.entries.length)!
    const line = word.entries[0]!
    const detail = await (await fetch(`${base}/api/words/${word.id}`)).json() as {
      groups: { entries: { id: number, linkId: number, url: string }[] }[]
    }
    const entry = detail.groups.flatMap(g => g.entries).find(e => e.id === line.id)!
    expect(entry.url).toBe(line.url)
    const path = new URL(line.url).pathname
    expect(path).toBe(`/c/${entry.linkId}`)

    const redirect = await fetch(base + path, { redirect: 'manual' })
    expect(redirect.status).toBe(302)
    expect(redirect.headers.get('cache-control')).toContain('s-maxage')
    const page = `/w/${encodeURIComponent(word.slug)}`
    expect(redirect.headers.get('location')).toBe(`${page}#c${entry.linkId}`)
    const html = await (await fetch(base + page)).text()
    expect(html).toContain(`id="c${entry.linkId}"`)
    expect(html).toContain(`id="entry-${entry.id}"`)
    // The same line as a Claim in the page's JSON-LD (#64).
    expect(html).toContain(`"@type":"Claim","@id":"${line.url}"`)
    // And in the line's «المرجع», in the cached page itself, so it works without JavaScript (#65).
    // The address is isolated left to right, so the Arabic around it cannot reorder it.
    const address = line.url.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
    expect(html).toMatch(new RegExp(`<bdi dir="ltr"[^>]*>${address}</bdi>، اطُّلع عليه في`))
    expect(html).toContain(`@misc{lahga-c${entry.linkId},`)
    const llms = await (await fetch(`${base}/llms.txt`)).text()
    expect(llms).toContain('/c/<id>، اطُّلع عليه في <تاريخ الاطلاع>.')
    // The live count per status and what each one means (#66).
    expect(llms).toMatch(/- حالة الأشكال: \d+ مسودة آلية \(\d+٪\)، و\d+ موثّقة من معجم منشور، و\d+ أكّدها متحدثون، و\d+ مختلف عليها\./)
    expect(llms).toContain('«مسودة آلية» (draft)')
    expect(llms).toContain('/about#status')
    expect((await fetch(`${base}/c/2147483647`, { redirect: 'manual' })).status).toBe(404)
  })

  it('takes a cited duplicate to the kept word after a merge', async () => {
    let cookie = ''
    const post = async (path: string, body: object) => {
      const res = await fetch(base + path, {
        method: 'POST', headers: { 'content-type': 'application/json', origin: base, cookie }, body: JSON.stringify(body),
      })
      expect(res.status, path).toBe(200)
      return res
    }
    const login = await post('/api/auth/login', admin)
    cookie = login.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
    const add = async (headword: string) => {
      const res = await post('/api/words', { headword, dialect: 'egyptian', form: 'بكرة' })
      return await res.json() as { id: number, slug: string }
    }
    const keep = await add('الغد')
    const absorb = await add('غدا')
    const word = await (await fetch(`${base}/api/words/${absorb.id}`)).json() as {
      groups: { entries: { linkId: number }[] }[]
    }
    const id = word.groups[0]!.entries[0]!.linkId
    const visit = () => fetch(`${base}/c/${id}`, { redirect: 'manual' })
    expect((await visit()).headers.get('location')).toBe(`/w/${encodeURIComponent(absorb.slug)}#c${id}`)

    await post('/api/admin/merge-words', { keepId: keep.id, absorbId: absorb.id })
    const redirect = await visit()
    expect(redirect.status).toBe(302)
    expect(redirect.headers.get('location')).toBe(`/w/${encodeURIComponent(keep.slug)}`)
  })

  it('links an entry to a second word, and folds two entries of one dialect into one (#70)', async () => {
    let cookie = ''
    const send = (path: string, body: object) => fetch(base + path, {
      method: 'POST', headers: { 'content-type': 'application/json', origin: base, cookie }, body: JSON.stringify(body),
    })
    const post = async <T,>(path: string, body: object) => {
      const res = await send(path, body)
      expect(res.status, `${path} ${await res.clone().text()}`).toBe(200)
      return await res.json() as T
    }
    const login = await send('/api/auth/login', admin)
    cookie = login.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
    type Detail = { slug: string, groups: { entries: { id: number, linkId: number, form: string, spellings: string[], examples: { text: string }[], dialect: { slug: string } }[] }[] }
    const detail = async (id: number) => await (await fetch(`${base}/api/words/${id}`)).json() as Detail
    const gulf = (d: Detail) => d.groups.flatMap(g => g.entries).filter(e => e.dialect.slug === 'gulf')

    // Three words, three Gulf entries: گلب twice, قلب once.
    const heart = await post<{ id: number }>('/api/words', { headword: 'فؤاد الدمج', dialect: 'gulf', form: 'قلب' })
    const core = await post<{ id: number }>('/api/words', { headword: 'لب الدمج', dialect: 'gulf', form: 'گلب' })
    const chest = await post<{ id: number }>('/api/words', { headword: 'صدر الدمج', dialect: 'gulf', form: 'گلب' })
    const kept = gulf(await detail(heart.id))[0]!
    const coreLine = gulf(await detail(core.id))[0]!
    const chestLine = gulf(await detail(chest.id))[0]!

    // Adding قلب under «لب الدمج» finds the entry under «فؤاد الدمج» and asks first.
    const asked = await send('/api/entries', { wordId: core.id, dialect: 'gulf', form: 'قلب' })
    expect(asked.status).toBe(409)
    const existing = (await asked.json() as { data: { existing: { id: number }[] } }).data.existing
    expect(existing.map(e => e.id)).toContain(kept.id)
    expect(await post<{ linked: boolean }>('/api/entries', { wordId: core.id, dialect: 'gulf', form: 'قلب', link: kept.id })).toMatchObject({ id: kept.id, linked: true })

    // The candidates for گلب include قلب; a fold across dialects is refused.
    const candidates = await (await fetch(`${base}/api/admin/fold-entry?entryId=${chestLine.id}`, { headers: { cookie } })).json() as { id: number }[]
    expect(candidates.map(c => c.id)).toContain(kept.id)
    const egyptian = await post<{ id: number }>('/api/words', { headword: 'قلب مصري الدمج', dialect: 'egyptian', form: 'قلب' })
    const egyptianEntry = (await detail(egyptian.id)).groups.flatMap(g => g.entries)[0]!
    expect((await send('/api/admin/fold-entry', { absorbId: chestLine.id, keepId: egyptianEntry.id, dryRun: false })).status).toBe(409)

    // گلب under «صدر الدمج» moves: the line keeps its id, the form becomes a spelling, the example comes along.
    await post('/api/examples', { entryId: chestLine.id, text: 'گلبي يعورني' })
    const dry = await post<{ moved: number }>('/api/admin/fold-entry', { absorbId: chestLine.id, keepId: kept.id })
    expect(dry.moved).toBe(1)
    expect(gulf(await detail(chest.id))[0]!.form, 'a dry run changes nothing').toBe('گلب')
    expect(await post('/api/admin/fold-entry', { absorbId: chestLine.id, keepId: kept.id, dryRun: false })).toMatchObject({ moved: 1, retired: 0, examples: 1 })
    const chestNow = gulf(await detail(chest.id))
    expect(chestNow).toHaveLength(1)
    expect(chestNow[0]).toMatchObject({ id: kept.id, linkId: chestLine.linkId, form: 'قلب', spellings: ['گلب'] })
    expect(chestNow[0]!.examples.map(x => x.text)).toContain('گلبي يعورني')

    // گلب under «لب الدمج», where قلب now hangs too: its line is retired, and its /c/ still reaches the word.
    expect(await post('/api/admin/fold-entry', { absorbId: coreLine.id, keepId: kept.id, dryRun: false })).toMatchObject({ moved: 0, retired: 1 })
    const coreNow = await detail(core.id)
    expect(gulf(coreNow).map(e => e.id)).toEqual([kept.id])
    const old = await fetch(`${base}/c/${coreLine.linkId}`, { redirect: 'manual' })
    expect(old.headers.get('location')).toBe(`/w/${encodeURIComponent(coreNow.slug)}`)
  }, 60_000)
})
