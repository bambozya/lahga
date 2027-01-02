# لهجة — Lahga

[![Spec-driven](https://img.shields.io/badge/development-spec--driven-informational)](CONTRIBUTING.md)
[![Specs](https://img.shields.io/github/issues/bambozya/lahga/spec?label=open%20specs)](https://github.com/bambozya/lahga/issues?q=is%3Aissue+is%3Aopen+label%3Aspec)
[![CI](https://github.com/bambozya/lahga/actions/workflows/ci.yml/badge.svg)](https://github.com/bambozya/lahga/actions/workflows/ci.yml)

معجم اللهجات العربية بمشاركة المستخدمين.

A user-driven, concept-based dictionary of Arabic dialects. Every page is one
meaning, with every dialect's word for it side by side, so the site can show how
the same idea is said across the Arab world. The headwords are in Modern
Standard Arabic because it is the register every reader shares; it labels the
meaning and is not the yardstick the dialects are measured against.

- **Live site:** https://lahga.fyi
- **Product description:** [docs/PROJECT.md](docs/PROJECT.md)
- **Database design:** [docs/DATA_MODEL.md](docs/DATA_MODEL.md)
- **Plan:** [docs/PLAN.md](docs/PLAN.md), phase by phase
- **What comes next:** [docs/ROADMAP.md](docs/ROADMAP.md)
- **How it's built:** [CONTRIBUTING.md](CONTRIBUTING.md), spec first

## Spec-driven development

Every feature and every fix starts as a spec, and no code is written until
the spec is agreed. A spec is a GitHub issue labelled
[`spec`](https://github.com/bambozya/lahga/issues?q=label%3Aspec), in three
parts:

- **Spec:** the problem, why it matters, the **acceptance criteria**, and what
  is out of scope. Each criterion names its proof: a unit test, the smoke test,
  or a live check on lahga.fyi.
- **Plan:** the decisions the work rests on, settled before building.
- **Tasks:** the steps.

The pull request copies the criteria and proves each one. CI typechecks,
tests, builds and smoke-tests every push, and blocks the deploy if anything
fails. The decisions every spec cites are numbered in
[docs/PLAN.md](docs/PLAN.md), [docs/ROADMAP.md](docs/ROADMAP.md) and
[docs/REFERENCE.md](docs/REFERENCE.md). The full process is in
[CONTRIBUTING.md](CONTRIBUTING.md).

## Status

The site is live and the two plans behind it, [PLAN.md](docs/PLAN.md) and
[REACH.md](docs/REACH.md), are shipped: accounts, contribution with revision
history, flags, moderation and proposals, an admin area, trigram search, share
cards, two daily games, the divergence ranking, dialect-versus-dialect pages,
a page per dialect form (`/f/دلوقتي`, «what does this word mean?»), open data
exports and `llms.txt` ([DISCOVERY.md](docs/DISCOVERY.md)), offsite backups,
an outside uptime check and error mails. Every push is typechecked, tested and
smoke-tested on GitHub Actions.

Forms drafted by a language model carry a «needs checking» mark until speakers
confirm them: every reader, signed in or not, can answer under the form
(`ReviewMark`), and a guest's answer counts half. General voting on words and
entries is built (API, scores, `VoteBox`) but hidden: nothing mounts the
component, until it is a feature again. What comes next is in
[ROADMAP.md](docs/ROADMAP.md), mirrored as the repository's GitHub issues.

## Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. No database setup is needed: without a
`DATABASE_URL` the server uses an embedded Postgres (PGlite) stored in
`.data/`, applies the migrations, and seeds the dialect tree plus a few sample
words on first start. Delete `.data/` to start fresh.

Locally an admin account is created on start (`admin@lahga.test` /
`lahga1234`, or your own values via `DEV_ADMIN_*` in `.env`), because
verification emails are only printed to the terminal in development.

Node 22 or newer. Production runs on Node 22 (see the `Dockerfile`).

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Production server build into `.output/` |
| `npm run preview` | Run the production build locally |
| `npm run db:generate` | Create a migration from schema changes |
| `npm run db:migrate` | Apply migrations to the database in `DATABASE_URL` |
| `npm run db:studio` | Browser UI over the database |
| `npm run typecheck` | Type-check the whole project |
| `npm test` | Unit tests of the rules: Arabic normalisation, the content rule, ranking, game dates, rate limits (`tests/unit/`) |
| `npm run test:smoke` | Boot the build on a fresh database and fetch six pages; run `npm run build` first (`tests/smoke/`) |
| `npm run import -- <file.json>` | Validate a seed file; `--commit` saves it, `--url` targets a server |
| `npm run check-variety -- <file.json>` | Fail on words whose dialects do not differ enough to earn a page |
| `npm run check-collisions -- <file.json>` | Warn about headwords that would silently merge into a different word already on the site |
| `npm run mark-review`, `review:batch` | Mark language-model drafts as «needs checking»; cut them into batches for a second model to review |
| `npm run hf:build` | Build the folder that goes to Hugging Face as a dataset, from the site's own export (`.data/hf-dataset/`; nothing is uploaded) |
| `npm run geo` | Download the IP-to-country data the search-miss log uses (the Docker build does it on every deploy) |
| `npm run add-examples`, `retire-extra`, `seed:*` | Seed maintenance and source converters; each explains itself in its header under `scripts/` |

## Project layout

```
app/                Vue side (Nuxt 4)
  layouts/          top bar, footer
  pages/            one file per route: / (search and random words), /w/[slug] with edit and
                    history, /f/[slug] (a dialect form), /d/[slug] and /d/[slug]/vs/[b], /dialects,
                    /divergent, the games (/games, /daily, /which-dialect), /data, /u/[id],
                    account pages, /review and /settings/admin/* for staff, static pages
  components/       AppLogo, WordCard and FormCard (search results), ReviewMark, VoteBox, FlagButton,
                    ContributeGate, the forms, ShuffleButton, ThemeSwitch, BreadCrumbs, admin pieces,
                    GameResult and GameShare (the end of any game's round)
  composables/      useSeo, useForm, useAnalytics, useSearchHeaders, useGameProgress (the game kit:
                    results, streak and round in progress in the browser) and useDailyProgress on it
  middleware/       auth, guest, staff, admin route guards
  assets/css/       main.css (the design), scale.css (fluid type and space), fonts.css
  error.vue         the error page
shared/             code used by both client and server
  config/rules.ts   every number worth tuning: game rules, thresholds, rate limits, cache times, list sizes
  tokens.ts         the palette, for the share cards and emails (main.css keeps its own copy, tested to match)
  utils/            Arabic normalisation and slugs, dialect language tags, the daily date helpers
server/
  api/              HTTP endpoints, one file per route; /api/admin/* for admins; /api/health for the container
  routes/           non-API routes: Google login callback, share-card images (/og/*), sitemap, robots, llms.txt,
                    the data exports (/data/lahga.json, /data/entries.csv), the IndexNow key, old /browse redirect
  middleware/       page cache, share-card rate limit, Google login redirect, search-visit (who searched, for the miss log)
  db/               Drizzle schema, connection with retry and migration lock, seed data (dialect tree, a few words)
  utils/            session, validation (incl. idParam, clampParam), rate limits, page cache, email, tokens,
                    games, form pages, contribution and admin helpers, ordering (cardEntries, dialectGroup),
                    dialects (entryCounts, topPairs), sql (rowsOf)
  plugins/          startup: warm the database and seed it, purge the page cache after edits, drop the session
                    cookie for anonymous visitors, mail server errors to the owner
drizzle/            generated SQL migrations, committed
scripts/            seed tooling (import, checks, review marks, source converters), the geo download and the backup restore drill
tests/unit/         Vitest: the rules, not the pages (npm test)
tests/smoke/        boots the build on a fresh database and fetches six pages (npm run test:smoke)
.github/workflows/  CI: typecheck, tests, build and smoke test on every push
ops/uptime/         the Cloudflare Worker that watches the site from outside
public/             favicons, the default share image, self-hosted fonts
docs/               product, data model, plans, roadmap, discovery
docs/seed/          seed data and its working notes; kept out of the repository entirely (.gitignore)
Dockerfile          the production image
```

## Design

The design is called Nuqta: ink, paper and one colour. It is documented at the
top of `app/assets/css/main.css`.

- **Classless.** Elements are styled by what they are, so the markup has to be
  honest: the feed is a `<dl>`, a dialect tag is `<a rel="tag">`, an example is
  `<q>`, a date is `<time>`, the vote score is `<output>`, the search box is
  `<search>`.
- **The brand mark is the nuqta**, the rhombic dot of the jeem in the logo
  (`AppLogo.vue`). It is the only decoration and always uses `--accent`.
- **Two type voices.** IBM Plex Sans Arabic speaks for the site, Noto Naskh
  Arabic for the words of the dictionary. The logo is Amiri Bold, outlined as
  SVG. All fonts are self-hosted under `public/fonts`.
- **Fluid scales.** Type and space steps come from Utopia (`scale.css`), so
  there are no breakpoints for sizing.
- **Light and dark** come from `light-dark()`. `ThemeSwitch.vue` can force one.
- **One palette.** The colours are defined twice on purpose: in `main.css` for
  the page, and in `shared/tokens.ts` for the share cards and emails.
  `tests/unit/palette.test.ts` fails if the two disagree.
- **Accessible by default.** Buttons are at least 44px, an action inside a line
  of text is a `button.link`, and the games announce each move through a live
  region and move focus with the round.
- The whole interface is right-to-left Arabic.

## Database workflow

- Change `server/db/schema.ts`, then `npm run db:generate` to create a migration.
- Locally, migrations are applied automatically on the next `npm run dev`.
- In production, pending migrations are applied automatically when the server
  starts (see `server/db/index.ts`). Pushing a new migration to `main` is enough.
- `npm run db:studio` opens a browser UI over the database.

## Production

The live site runs on one netcup server (VPS 500, Debian 13, Nuremberg), managed
with [Coolify](https://coolify.io), a self-hosted dashboard at
`https://coolify.lahga.fyi`. The domain is registered at Cloudflare, which also
serves its DNS.

- **Deploys.** GitHub Actions (`.github/workflows/ci.yml`) typechecks, tests,
  builds and smoke-tests every push. On `main`, once all of that passes, its
  `deploy` job asks Coolify's API to deploy (#9). Coolify pulls the repository,
  builds the `Dockerfile` on the server, waits for `/api/health` to answer,
  then swaps the running container. The job waits for the result and checks
  the live site. A red run never deploys, and a failed build leaves the old
  version running. The job needs the repository secret `COOLIFY_TOKEN`, a
  Coolify API token with the deploy and read permissions. Coolify's own push
  webhook is switched off.
- **Database.** PostgreSQL 17 runs in its own container next to the app and is
  not reachable from the internet. The app gets its address through the
  `DATABASE_URL` variable, set in Coolify.
- **Backups.** Coolify dumps the database every night at 03:00, keeps the
  last 14 dumps under `/data/coolify/backups` on the server, and uploads each
  one to a Scaleway bucket in Paris. `scripts/restore-drill.sh` proves a dump
  restores; run it now and then.
- **Uptime.** A Cloudflare Worker in `ops/uptime/` checks the site every five
  minutes from outside and emails info@lahga.fyi when it goes down or comes back.
- **Errors.** A server failure (a 5xx) is emailed to `ERROR_EMAIL`, else
  `CONTACT_EMAIL`, at most once per distinct error per hour
  (`server/plugins/error-mail.ts`). Opening `/api/admin/test-error` as an admin
  fails on purpose, to check the mail arrives.
- **HTTPS.** Coolify's proxy (Traefik) obtains and renews Let's Encrypt
  certificates on its own. `http://` and `www.` redirect to `https://lahga.fyi`.
- **Server access.** SSH with a key only; password login is disabled. Security
  updates install automatically, fail2ban blocks repeated login attempts, and
  Coolify's setup ports are firewalled off (`/usr/local/sbin/lahga-firewall.sh`).

### Configuration

Secrets live in Coolify's environment variables, never in the repository. See
`.env.example` for the full list: database, site URL, session secret, Brevo
(email), Google login, Turnstile, contact form address, the import token for
scripts, the local dev admin, the Umami analytics id, and the IndexNow key
(`docs/DISCOVERY.md`).

### Rotating credentials, once a quarter

Every third roadmap review. Each new value goes into Coolify (or where noted),
then the app is redeployed.

- **netcup root password** (the server panel; SSH itself uses a key).
- **Coolify API token** (Coolify, Keys & Tokens), if one is kept for scripts.
- **`IMPORT_TOKEN`**: Coolify and the local `.env` together.
- **`BREVO_API_KEY`**: in Coolify and in the uptime Worker
  (`cd ops/uptime && npx wrangler secret put BREVO_API_KEY`).
- **Scaleway bucket key** for backups: Coolify's S3 storage settings, then
  `~/.scaleway-backup` for the restore drill.
- **Google client secret** and **Turnstile secret**: only if one may have
  leaked, since rotating them gains little otherwise.
- **`NUXT_SESSION_PASSWORD`**: only after a leak; changing it signs everyone
  out.

## Rules

- The site and its content are Arabic script only. Content fields reject Latin
  letters; see `shared/utils/arabic.ts`.
- Nothing is lost. Authors may edit and delete their own rows, but every
  create and edit writes a revision (visible at `/w/[slug]/history`), and a
  delete only changes the status. See `docs/DATA_MODEL.md`.
- A word earns a page only if the dialects say it differently, and no
  definition may just repeat the word it hangs under. `npm run check-variety`
  flags the first before an import; the importer refuses the second
  (`echoesWord` in `server/utils/contribute.ts`). A dialect form's page is
  offered to search engines only if it says something its MSA word does not
  (`server/utils/forms.ts`). Drafts count: they are marked on the page, not
  hidden from search engines (decision 12 in `docs/REFERENCE.md`).

## Licence

Two licences, because the code and the content are different things.

**The code**, everything in this repository, is under the
[GNU Affero General Public License v3.0](LICENSE). Run it, change it, host it.
If you host a changed copy, publish your changes under the same licence and
give its users a way to the source, as the site's footer does for this one.
Copyright (C) 2026 Yasser Maslout-Siegfried.

**The content** (words, dialect forms, definitions, notes, examples, dialect
descriptions, and the seed files that are kept outside this repository) is published under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). That choice is
not free: parts of the seed come from Maknuune and Wiktionary, both BY-SA, and
share-alike material can only be passed on under the same licence. The sources
are credited on /about. Contributors agree to it
on /terms, and ContributeGate says so next to every form.

**Neither licence covers** the name «لهجة» or the jeem-dot logo. The fonts in
`public/fonts/` (Amiri, IBM Plex Sans Arabic, Noto Naskh Arabic) keep their
own SIL Open Font License.

## Roadmap

[docs/ROADMAP.md](docs/ROADMAP.md) is the plan from here: five tracks
(foundation, cheap to change, content, community, product), each with Now,
Next and Later. Every item is also a GitHub issue, grouped by milestone.
[docs/PLAN.md](docs/PLAN.md) and [docs/REACH.md](docs/REACH.md) are the two
earlier plans, kept as a record of what was built and why. Each item is a spec
(see [Spec-driven development](#spec-driven-development)).
