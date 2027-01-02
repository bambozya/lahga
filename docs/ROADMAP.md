# Roadmap

Written 2026-09-21. [PLAN.md](PLAN.md) built the dictionary and
[REACH.md](REACH.md) built the reasons to visit it. Both are shipped. This
document is about what comes after a fast first week: making the site hard to
lose, cheap to change, and worth contributing to.

It is organised differently from the two before it, on purpose. See "How this
plan bends" before reading the tracks.

## Where things stand

Measured on 2026-09-21, from the repository and the live site.

**The product.** Live at lahga.fyi and healthy. Accounts, contribution with
revisions, votes, flags, admin area, trigram search, share cards, two daily
games, the divergence ranking, dialect-versus-dialect pages, Arabic word URLs,
cached public pages, cookie-free analytics. 108 commits in seven days.

**The content.** 484 headwords, 8,570 entries, 2,459 examples in the seed
files; the live sitemap lists 555 URLs.

- A typical word covers 13 dialects and all 10 top-level groups. This is
  strong.
- Almost everything is tagged at group level (مصري، عراقي، خليجي). 12 of the
  33 sub-dialects have no entries at all: صعيدي، إسكندراني، بحريني، قطري،
  عماني، شرق السعودية، صنعاني، عدني، حضرمي، بغدادي، موصلي، بصراوي. Seven more
  have under 50.
- 28% of entries have an example. 20 words have none. 31 words have no
  definition. No row is marked as a proverb, although a sayings file exists.
  *(2027-01-01: it holds no proverbs, and neither does the site; see C1.)*
- 7,278 Palestinian-only words and 11 Jordanian-only words wait in
  `docs/seed/candidates/`. By the content rule, one dialect's form is not a
  page, so they cannot be imported as they are.

**The engineering.** Built fast, and that was the right call. What speed left
behind:

- No tests, no CI, no linter. `nuxt typecheck` exists and nothing runs it.
- No error tracking and no outside uptime check. A failure at night is found
  by a visitor.
- Backups are nightly, and they live on the same server as the database.
- If the database is unreachable for a moment while the app starts, the app
  remembers the failure and answers 500 to everything until someone restarts
  it (`server/db/index.ts`).
- The rate limiter has a bug: hourly and daily limits are in practice trimmed
  to 15 minutes (`server/utils/rateLimit.ts`, the sweep uses the wrong
  window). Search and the share-card images have no limit at all.
- The page cache never forgets and never gets told about edits. An entry an
  admin hides can stay visible, and odd URLs (`/w/x?n=1`, `?n=2`, …) grow
  memory without bound.
- Small tweaks are expensive. Game rules, rate limits and thresholds are
  magic numbers across about 20 files. The accent colour lives in CSS, again
  in the share cards, again in the emails, and the favicon uses a different
  red altogether. The two games are near copies of each other.

**What is not known.** How many people have registered, and whether anyone
outside the founder has contributed. The admin page shows totals for today
only. Every community decision below depends on these numbers.

## The premise

The next level is not more features. Three things hold the site back, in this
order:

1. **It can be lost, and it can fail silently.** One disk failure takes the
   database and its backups together. Nothing tells anyone when the site is
   down.
2. **Change is more expensive than it should be.** Every tweak touches many
   files and nothing checks the result. That is what makes a solo project
   slow down and then stop.
3. **The dictionary has one voice.** Nearly all content was seeded by us. The
   contribution loop is built but unproven, and the site's promise is that
   real people say these things.

So: secure it, make it cheap to change, then turn visitors into contributors.
Distribution (REACH.md) comes after the first of these, not before.

## How this plan bends

The earlier plans were numbered phases. That works when the work is known.
From here on it is not, so:

- **Tracks, not phases.** Five tracks that do not depend on each other except
  where an item says so. Any track can pause without blocking the rest.
- **Now, Next, Later.** Only *Now* is a commitment. *Next* is the current best
  guess. *Later* items carry a **trigger** instead of a date: a measurable
  condition that says when the item becomes worth doing. Until the trigger
  fires, it is not work.
- **Every item stands alone.** Each has a reason, a size and acceptance
  criteria. Dropping one never breaks another.
- **Every item is a spec.** Each item is a GitHub issue labelled `spec`, in
  three parts: *Spec* (problem, why, acceptance criteria, out of scope),
  *Plan* (the decisions it rests on) and *Tasks*. See
  [CONTRIBUTING.md](../CONTRIBUTING.md). This file is the index. Each item
  gives its reason, size or trigger in a few lines, links its spec and says
  where it stands: done, in progress, open, waiting for its trigger, or closed
  without being built. The full criteria, decisions and tasks live in the
  issue only (decision 4: one source of truth). A new item gets its spec
  before it gets a line here. A *Later* item's criteria stay a draft until its
  trigger fires.
- **Changing your mind is cheap.** New decisions go in the decision log at the
  bottom as one line with a date. Items move between horizons by cut and
  paste. The document is never rewritten.
- **A review every four weeks.** Half an hour, described near the end. It is
  what keeps this file true.

Sizes assume evenings and weekends, as in PLAN.md.

## Decisions taken

1. **Foundation before growth.** No distribution push until Track A *Now* is
   done. A spike that finds the site down, or a lost database, cannot be
   undone.
2. **One server, one process, no new moving parts.** No Redis, no queue, no
   second instance. What is kept in memory gets bounded, not distributed.
   The trigger to revisit is in Track A *Later*.
3. **Tests guard the rules, not the pages.** Unit tests for the pure functions
   that encode the site's rules, plus one smoke test that boots the app. No
   coverage target, no component tests.
4. **One source of truth per tweakable thing.** A rule lives in one file. A
   colour lives in one file. Everything else reads from there, and a test
   fails when a copy drifts.
5. **Depth before count.** Finish the 484 words (examples, definitions,
   sub-dialects) before chasing thousands. New words come from what visitors
   searched for and did not find, not from a target number.
6. **Sub-dialects are for the community, not for seeding.** We do not know
   how Basra differs from Baghdad; people from Basra do. The empty corners are
   the invitation.
7. **The games can be cheated by their own player, and that is accepted.** A
   game with no account cannot stop someone passing six times to read the
   answer. The server protects two things only: the answer is not in the page,
   and a guess is checked against the right day's word.
8. **Spelling follows CODA\*, with no exception for /g/.** Historical ق is
   written ق in every dialect (قلب, قهوة, أقول), whether said /g/, /q/ or
   /ʔ/; گ and ڨ are recorded as variants (#43) so they are still found, and
   the sound lives in the pronunciation field (#45). Dialect letters stay
   for sounds with no etymological letter: چ ڤ پ. Decided 2026-10-31.

## Track A: foundation

Goal: the site cannot be lost, and cannot fail without someone knowing.

### Now

**A1. Backups that leave the building, and a restore drill** — spec [#1](https://github.com/bambozya/lahga/issues/1), done. (half a day,
after you provide a bucket). Coolify can send its nightly dump to any
S3-compatible storage. *Acceptance criteria, in short:* last night's dump has been downloaded to
the Mac, restored into a scratch Postgres, and the site runs against it. A
backup nobody has restored is a hope, not a backup. The same bucket later
serves audio (Track E).

**A2. A start-up that heals itself** — spec [#2](https://github.com/bambozya/lahga/issues/2), done. (half a day). Do not remember a failed
database connection; retry with a growing delay. Take a Postgres advisory lock
around migrations, because during a deploy the old and new containers briefly
run together. *Acceptance criteria, in short:* restarting the database container while the app is
up ends in a working site with no manual restart.

**A3. Eyes** — spec [#3](https://github.com/bambozya/lahga/issues/3), done. (half a day). Two parts:
- Errors: a Nitro error hook that emails the admin through Brevo, at most once
  per distinct error per hour. No new service to run. Upgrade to a self-hosted
  GlitchTip only if the emails become noise.
- Uptime: a check from **outside** the server, because a monitor on the same
  machine dies with it. Which service is your call (see "Needs from you").

*Acceptance criteria, in short:* a deliberately thrown error reaches your inbox, and stopping the
app container produces an alert within five minutes.

**A4. A cache that forgets, and listens** — spec [#4](https://github.com/bambozya/lahga/issues/4), done. (1 day). Ignore unknown query
strings in the cache key, cap how long stale pages may be served, cap the
number of entries. Purge the word's and dialect's pages after an edit, a
hide, a revert or an import. *Acceptance criteria, in short:* an entry hidden by an admin is gone
from the public page within a minute, and ten thousand requests with random
query strings do not grow memory.

**A5. Limits that mean what they say** — spec [#5](https://github.com/bambozya/lahga/issues/5), done. (half a day). Fix the sweep so each key
keeps its own window. Add limits to search and to the share-card routes (each
card render blocks the server while it draws). Validate query parameters:
cap the length of `q`, clamp `limit`. *Acceptance criteria, in short:* a test proves an hourly
limit lasts an hour, and `?limit=-5` answers 400 instead of 500.

**A6. A safety net** — spec [#6](https://github.com/bambozya/lahga/issues/6), done. (1 day, then a habit). Vitest on the pure rules:
`normalizeArabic`, `slugify`, `isArabicOnly`, `echoesWord`, `wilson`,
`groupByRegion`, the daily date helpers, the rate limiter, the LRU, and the
divergence score and guess matching once B1 has pulled them out. One smoke
test boots the app on PGlite and fetches six pages. A GitHub Action runs
typecheck and tests on every push. *Acceptance criteria, in short:* a failing test is visible
before a deploy. (Blocking the deploy itself shipped as #9, 2026-12-27.)

**A7. A guess knows its day** — spec [#7](https://github.com/bambozya/lahga/issues/7), done. (2 to 3 hours). The client sends the puzzle's
date with each guess; the server checks the guess against that day's word and
refuses dates other than today and yesterday. Fixes wrong results around
midnight UTC in both games. Reveals re-check that the entry is still visible.

**A8. Housekeeping** — spec [#8](https://github.com/bambozya/lahga/issues/8), done. (1 hour). Change the netcup root password if that has
not happened yet. An alert on the admin page when the curated daily queue
drops under 14 days.

**A9. Every change names its spec** — spec [#78](https://github.com/bambozya/lahga/issues/78), in progress. (an evening,
once its decisions are taken). A CI check that fails a change naming no open
spec, so "no code without a spec" is a rule the repository checks rather
than a habit. Most work goes straight to `main` without a PR, so the first
decision is whether pushes are checked too, and whether an unchecked push may
deploy. *Acceptance criteria, in short:* a PR or push naming no open spec
fails a check called `spec`, a PR naming one passes, and the exemptions are
short and written down.

**A10. Every pull request is reviewed against its spec** — spec [#80](https://github.com/bambozya/lahga/issues/80), done. (minutes
a PR). The `spec` check proves a PR names its spec, not that it does only
what the spec asks. Before merging, the maintainer reads the diff beside the
spec and ticks the «Scope review» checklist in the PR template. *Acceptance
criteria, in short:* every merged PR has its «Scope review» ticked, and a
change outside its spec is caught there.

**A11. The «Scope review» ticks are checked** — spec [#84](https://github.com/bambozya/lahga/issues/84), in progress. (an evening).
A10's checklist is a habit: #83 merged with its boxes empty. A required
check, `scope-review`, fails until every box is ticked by someone with write
access after the latest push. *Acceptance criteria, in short:* a PR with an
empty box, ticks from an outsider, or ticks older than the last push fails;
ticking the boxes reruns the check and it passes.

### Next

- **Precomputed rankings.** — spec [#10](https://github.com/bambozya/lahga/issues/10), open. Divergence scores, dialect pairs and group counts
  move into a table refreshed after imports and hourly. The sitemap is cached
  on the server.
- **Content-Security-Policy.** — spec [#11](https://github.com/bambozya/lahga/issues/11), open. Report-only first, enforced when the report is
  clean.
- **Small debts** — spec [#12](https://github.com/bambozya/lahga/issues/12), done. (pulled into *Now* in the 2026-12-29 review, #12): `tidy`
  writes revisions; trigram indexes declared in `schema.ts`; timing-safe
  token comparison; a password reset ends other sessions; pagination on
  dialect pages.

### Later, with triggers

- **Rate limits in Postgres, then a second instance.** — spec [#13](https://github.com/bambozya/lahga/issues/13), waiting for its trigger. Trigger: CPU above
  70% for an hour on a normal day, or a deploy needs zero downtime.
- **Meilisearch.** — spec [#14](https://github.com/bambozya/lahga/issues/14), waiting for its trigger. Trigger: search slower than 300 ms at the median, or
  people ask for typo tolerance trigram cannot give.
- **Structured logs.** — spec [#15](https://github.com/bambozya/lahga/issues/15), waiting for its trigger. Trigger: a bug that could not be traced from the error
  emails.

## Track B: cheap to change

Goal: a small tweak is a one-line change that a test confirms. This track is
what "flexible" means in practice.

### Now

**B1. One rules file** — spec [#16](https://github.com/bambozya/lahga/issues/16), done. (1 day). `shared/config/rules.ts`: game rules
(reveals, rounds, match thresholds, attempts), the rate-limit table, content
thresholds (minimum forms, minimum shared words for a pair page), cache
durations, card limits. Named constants, each with a comment saying what
changes when it changes. Validators and handlers import from it. *Acceptance criteria, in short:*
changing the daily game from six reveals to five is one line, and the tests
still pass.

**B2. One palette** — spec [#17](https://github.com/bambozya/lahga/issues/17), done. (half a day). `shared/tokens.ts` holds the colours. The
share cards and emails import it. `main.css` keeps its own copy, because CSS
should stay plain CSS, and a test reads the file and fails if it disagrees.
The favicon is corrected to the real accent. *Acceptance criteria, in short:* changing the accent
is two edits and the test tells you if you forgot one.

**B3. A game kit** — spec [#18](https://github.com/bambozya/lahga/issues/18), done. (2 days). One `useGameProgress(key)` composable with a
version number in the stored shape, a migration step, and a cap on history.
One share component, one result component. The repeated `.head` block and
accent panel move into `main.css`. Along the way: the archive page stops
saying «خمّنتها» for a lost game, the streak is finally shown, and a quiz
round survives a refresh. *Acceptance criteria, in short:* a third game would be one page and one
endpoint with nothing copied.

**B4. Server helpers** — spec [#19](https://github.com/bambozya/lahga/issues/19), done. (1 day). One `rows()` helper instead of eight copies
of the same guard. `cardEntries` and the group mapping extracted. Shared
validators for route and query parameters. Constants move out of handler
files so utilities stop importing from routes.

**B7. Roadmap and docs upkeep** — spec [#79](https://github.com/bambozya/lahga/issues/79), in progress (standing: it stays open). (minutes
per pull request). Since #78, every change goes through a pull request that
names an open spec. This is the spec for keeping the documents true:
decision-log lines, moving items between horizons, status markers, and
figures or sentences that have gone stale, in `docs/` and README.md. Code,
process rules and new items need specs of their own. *Acceptance criteria,
in short:* each pull request under it touches only `docs/**` and README.md,
and a new decision is also a line in the log. The `spec` check enforces the
scope: #79 carries the `docs-only` label, and a pull request naming it fails
if it touches any other file.

### Next

**B5. Accessibility pass on the games and forms** — spec [#20](https://github.com/bambozya/lahga/issues/20), done. (1 day). A live region that
exists before the feedback does, focus moved after each guess, the six
`href="#"` links become buttons, 44px touch targets, `ThemeSwitch` survives a
private window, the result image's alt text states the score.

**B6. Docs that match the code** — spec [#21](https://github.com/bambozya/lahga/issues/21), done. (half a day). README and DATA_MODEL brought
up to date. A short `docs/HOWTO.md` with five recipes: add a dialect, add a
game, change a rule, add a source, ship a migration. Written for you six
months from now.

## Track C: content

Goal: every page that exists is complete, and new pages answer real demand.
The content rule stands: a word earns a page only if dialects say it
differently, and no line repeats the word it hangs under. «Nothing is
AI-written» no longer holds: since 2026-12-26 lines start as openly labelled
AI drafts that speakers correct (docs/REFERENCE.md), and decision 11 there
stops new drafting waves until correcting is used.

### Now

**C1. Finish what exists** — spec [#22](https://github.com/bambozya/lahga/issues/22), done. (a few evenings). *Done 2027-01-02, #22 closed:*
every active word has a definition, and `check-variety` passes on the live
export (0 of 2,306 flagged, 4 kept on purpose).
- ~~The 20 words with no example and the 31 with no definition.~~ Restated
  2026-12-30 for the 2,311-word site (#22): **definitions for the 138 words
  that have none** (135, and three more the tidy step cleared on 2027-01-01
  for only repeating their word). Drafted as short MSA glosses 2027-01-01
  and checked before `npm run definitions:apply` wrote them; the step fills
  only an empty definition. **134 are live** (2027-01-01, each a revision):
  125 as drafted, 9 reworded where the draft leaned on the headword's root.
  The last three, whose sense had to be decided first, went live 2027-01-02:
  يعلم as «teaches», يصدق as «believes», دوامة as «whirlpool». رأس got none:
  it was retired (below). Examples moved to C3 (#24), since
  examples are never invented.
- ~~The 10 rows `check-variety` still flags: fix or retire each.~~ Run on the
  live export 2027-01-01: 9 flagged. Four are real splits and sit on a keep
  list with the reason (كراث، مِرفق، نذل، نظيف; `scripts/lib/variety-keep.json`).
  Of the other five, four were retired the same day: رأس، يسلق، رقبة، and
  فيسع, whose one Yemeni line now sits under «بسرعة». The fifth, فديتك بروحي,
  had only two lines and was the same expression as «روحي فداك»: it was
  folded into that word on 2027-01-02 (`merge-words`), which took its two
  confirmed lines. **`check-variety` is done.** The same day, 3 definitions
  and 147 meanings that only repeated their word were cleared, each as a
  revision.
- ~~Mark the real proverbs in the sayings file as `proverb`, so that kind can
  become a filter.~~ Checked 2027-01-01: the site and the sayings file have
  none, so nothing to mark. Proverbs come in as new content, each with its
  equivalents in other dialects, under «Proverbs as their own list» (#26).

**C2. The weekly miss list** — spec [#23](https://github.com/bambozya/lahga/issues/23), in progress. (a habit, not code). Once a week, open
`/settings/admin/search-misses`, take the words people looked for, run them
through `check-variety`, seed the ones that pass. *Acceptance criteria, in short:* it has happened
four weeks in a row.

**C6. Settle the spelling flags** — spec [#46](https://github.com/bambozya/lahga/issues/46), in progress. (back in *Now* 2026-12-30, #46). 556 flags
on 537 forms against the CODA\* house style. The 486 on AI drafts go to the
model reviewer in batches. What it accepts is applied as a revision, with the
old spelling kept under «كتابات أخرى»; the line stays a draft. The 70 on
cited or confirmed lines are settled by a person on the word pages. *Done
when:* `coda:flags` lists only forms kept on purpose and the reviewer's
«unsure» answers.

*Progress 2026-12-30.* The model-reviewer pass is done: 14 batches, 523
answers, 274 spellings written to the live site, 177 forms on the keep list
(mostly French loanwords with گ). Seven answers were corrected by hand
before applying. 127 flags are left. 7 are forms the reviewer could not
settle («گطف»، «دنگة»، «لوگي»، «ينگ»، «يگمبز»، «گرنة»، «يگدم»), now for a
person too. 120 are for a person: the 70 on cited or confirmed lines, 39
merges where the dialect already has the new spelling, and a few forms whose
harakat or shadda must be redone by hand. Left: that person part, on the word
pages.

*C6.1 (spec [#70](https://github.com/bambozya/lahga/issues/70), done). Link an entry to another word, and fold a duplicate into it.*
Shipped 2026-12-30 in 6ed0490; #70 closed. Of
the 39 merges, 25 are two entries under the same word, 11 are the same
dialect word under two headwords, and 3 are homographs that stay apart. The
import already links one entry to several words; a person cannot. #70 lets
the add form link an existing entry instead of making a new one, and adds a
fold for admins and moderators («دمج» on the word page). The fold suggests
the entry a duplicate belongs to, shows a dry run, moves the duplicate's
links and examples (votes, draft marks and `/c/<id>` survive), puts its
spelling under «كتابات أخرى», and retires it. The 36 merges that are not
homographs are now one step each on the word page; settling them is part of
C6's person work.

### Next

**C3. Examples where people look.** — spec [#24](https://github.com/bambozya/lahga/issues/24), open. Raise example coverage from 28% towards
50%, starting with the most-viewed word pages in Umami rather than in
alphabetical order.

**C4. The next open source.** — spec [#25](https://github.com/bambozya/lahga/issues/25), open. The candidates need a second and third dialect
to become pages. Tharwa, DiaLEX and MADAR are ruled out or unconfirmed
(`seed/SOURCES.md`). Finding an openly licensed Egyptian, Gulf, Iraqi or
Maghrebi lexicon is a research task with an uncertain result, which is why D3
exists as the other way to complete them.

**C5. Say what Lahga records** — spec [#44](https://github.com/bambozya/lahga/issues/44), done. (an hour, #44). A paragraph on the about page:
Lahga records which word a dialect uses, not exactly how it sounds; forms are
written the way speakers write them online; pronunciation is the job of audio.
One line of the same guidance on the add-word page. It answers the first
objection dialectologists raised (2026-10), that Arabic script cannot show
dialect pronunciation.

### Later, with triggers

- **Proverbs as their own list.** — spec [#26](https://github.com/bambozya/lahga/issues/26), waiting for its trigger. Trigger: 50 rows marked `proverb`.
- **A few thousand words before a push** (REACH.md's target) stays the goal.
  It is reached through C2, C4 and Track D, not through a seeding sprint.
- **Core words that every dialect says alike.** — spec [#77](https://github.com/bambozya/lahga/issues/77), waiting for its trigger. About 300 everyday Standard
  Arabic words are ready but not on the site: شمس، كلب، باب، يكتب، أحمر, the
  numbers, most days of the week. They were retired (2026-09) or never added
  because the content rule gives a page only to a word the dialects say
  differently. They sit, with their forms and examples, in the local seed
  files `docs/seed/retired/one-form.json` (129 words, one form everywhere) and
  `retired/two-form.json` (170 words, exactly two, some of them real splits
  like لبن / حليب). A gap check on 2026-09-27 found no other core word
  missing that the dialects say differently. Trigger: a decision to make the
  site a full Standard Arabic dictionary rather than a comparison of
  differences. Then: one import command per file, two-form first.

## Track D: the community loop

Goal: a visitor who knows a word we lack can give it to us in under a minute.
Today the login wall appears before the form does (`ContributeGate.vue`).

### Now

**D1. Know the numbers** — spec [#27](https://github.com/bambozya/lahga/issues/27), done. (half a day). The admin page gains weekly figures:
registrations, verified accounts, contributions by people other than the
system user, votes, flags. *Acceptance criteria, in short:* you can say how many strangers
contributed last week. Everything below is sized by that answer.

**D5. «هل تُقال هكذا؟»: drafts, one at a time** — spec [#50](https://github.com/bambozya/lahga/issues/50), done. (shipped 2026-11-15, #50).
3,542 forms are language-model drafts no speaker has confirmed, and the
line under a draft on a word page only reaches whoever happens on that page.
`/check` hands them out one after another: pick a dialect once (remembered in
the browser; `/check?dialect=libyan` is a link to send a speaker), one card,
three answers (نعم، لا، لا أعرف), «تراجع» for the last one, a count of your
own. Answers go where the word-page line sends them. The queue leaves out what
the visitor answered, what a member added, and what speakers turned down (net
−2, the mirror of what confirms), which `/review` lists for staff. Drafts
with answers come first so they get confirmed instead of spreading thin.
Guest answer limit 60 → 240 an hour. *Acceptance criteria, in short:* a signed-out stranger on a
phone answers twenty drafts in a row without leaving the page.

**D6. «هل تُقال هكذا؟» as rounds** — spec [#51](https://github.com/bambozya/lahga/issues/51), done. (shipped 2026-11-15, #51). D5 gave nothing
back: an endless queue and a grey count, and people left after three cards.
Now a round is ten cards under a row of nuqtas, then a result panel with a
daily streak (the games' kit, its own key), a line to share that carries the
`/check?dialect=…` link, and «جولة أخرى». An answer that settles a draft turns
its nuqta green and says so at full size. The picker is a list: main dialects
with their sub-dialects indented under them, each with a bar of how many of
its forms a speaker stands behind. The rule that holds: a card counts once it
is seen, so «لا» and «لا أعرف» move the round on exactly as «نعم» does; no
points, no leaderboard. On `/games` the entry reads as the third thing to do
each day, with an icon that can be read (`rule`: a check and a cross, #53).
Left as an idea: showing how others answered, after you answer.
A main dialect with fewer forms of its own than its largest sub-dialect is a
heading without a bar (#54, shipped 2026-11-16): «مغاربي», five forms over
four dialects with thousands, no longer shows a full bar above them.

### Next

**D2. «كيف تقولها في لهجتك؟»** — spec [#28](https://github.com/bambozya/lahga/issues/28), closed, not built. (closed in the 2026-12-29 review, #28: it
continues as part of R2 in docs/REFERENCE.md, guest proposals and «نقول بدلها»). On a word page, a visitor picks
their dialect once (remembered in the browser). If that dialect has no entry
for the word, the page asks for it with one field. The form comes first and
the account second: what they typed is kept through login or registration and
submitted after. *Acceptance criteria, in short:* a signed-out stranger can go from a word page to
a submitted entry without retyping anything.

**D3. The workshop** — spec [#29](https://github.com/bambozya/lahga/issues/29), waiting for its trigger. (3 to 4 days; moved to *Later* in the 2026-12-29 review,
#29, trigger: 20 contributors. D1 showed 2 contributors ever). The Palestinian-only candidates become a queue at a `noindex` page:
«الفلسطيني يقول كذا، فكيف تقولها أنت؟». A candidate is promoted to a real word
automatically once it has three different forms from different groups. First,
filter out the 3,043 candidates whose form equals the headword, which are
unlikely to diverge. This turns the content rule from a wall into a task.

**D4. Empty corners ask for help** — spec [#30](https://github.com/bambozya/lahga/issues/30), open. (half a day). The dialect page already
shows sub-dialects with nothing in them. Each gets a line: «من البصرة؟ أضف
أول كلمة». Follows decision 6.

### Later, with triggers

- **Recognition.** — spec [#31](https://github.com/bambozya/lahga/issues/31), waiting for its trigger. Counts on the profile, «أول من أضاف من البصرة». Trigger: 20
  contributors.
- **Email when your entry gets votes.** — spec [#32](https://github.com/bambozya/lahga/issues/32), waiting for its trigger. Trigger: 50 contributors; needs an
  unsubscribe link and a privacy page update.
- **Reputation and trusted users** — spec [#33](https://github.com/bambozya/lahga/issues/33), waiting for its trigger. (PLAN.md 6.5). Trigger: more than 20 open
  flags or proposals per week for a month.

## Track E: product

Nothing here is *Now*. The site has enough features for its content.

### Next

- **Installable** — spec [#34](https://github.com/bambozya/lahga/issues/34), open. (half a day): a web manifest and icons, so the daily game
  can sit on a home screen. No service worker yet.
- **My dialect** — spec [#35](https://github.com/bambozya/lahga/issues/35), closed, not built. (closed in the 2026-12-29 review, #35: continues as part of
  R3 in docs/REFERENCE.md): the chosen dialect is listed first on word pages.
- **Midnight where you are** — spec [#36](https://github.com/bambozya/lahga/issues/36), waiting for its trigger. (half a day on top of A7): the game rolls over at
  the player's local midnight instead of 02:00 or 03:00 in Cairo and Riyadh.
  The server accepts today's date plus or minus one. Decided «not now» in
  the 2026-12-29 review: moved to *Later*, trigger: players ask (#36).
- **One spelling per form, following CODA\*** — spec [#46](https://github.com/bambozya/lahga/issues/46), in progress. (shipped 2026-11-15 as code; the review pass over the flagged forms is
  C6 in Track C *Now*, #46): a one-screen Arabic house-style page with the
  handful of CODA\* rules (etymological ق ث ذ ض ظ, ة kept, clitics attached,
  dialect letters only where no etymological letter exists), the main form
  made canonical, and a script that flags the existing forms that break the
  rules for reviewers to settle in batches. Decision 8.
  Pointed to by Nizar Habash (CAMeL Lab) on ARABIC-L, 2026-10-30; promised
  there. The MADAR lexicon is a reference, never a source: its licence is
  non-commercial.
- **Other spellings of one word** — spec [#43](https://github.com/bambozya/lahga/issues/43), done. (shipped 2026-11-15, #43): an entry
  carries the other ways speakers spell it (Darija *had*: هذا، هدا، هاد، هاذ،
  هد، هذ) in `entry_spellings`; search and the form pages find every one of
  them, the form page redirects a variant to the main form's address, the
  entry shows «وتُكتب أيضاً», both exports carry the list. The main form is
  the canonical spelling (#46); the rest are variants under it.
- **Pronunciation in writing** — spec [#45](https://github.com/bambozya/lahga/issues/45), done. (shipped 2026-11-15, #45): a `pronunciation`
  field per form in CAPHI, the ASCII notation from the same paper (`d i l w a
  2 t i`), validated against the inventory at input, shown under the form on
  the word and form pages, in both exports, with the symbol table at
  /pronunciation. The cheap sibling of audio: it answers "the script cannot
  show the Moroccan schwa" before the bucket exists and stays next to the
  clip afterwards. Promised to Nizar Habash on ARABIC-L.
- **Short vowels on forms** — spec [#47](https://github.com/bambozya/lahga/issues/47), done. (shipped 2026-10-31, #47): a `form_vocalized` field
  (يِغَنِّج) shown as the display form, validated to strip back to the bare
  `form`, which stays canonical and searchable. Asked for at input; the
  existing forms filled in by reviewers over time. Asked for by Nesrine
  Basheer (UBC) on ARABIC-L for learners; promised there. Three layers:
  harakat for readers, CAPHI (#45) for precision, audio (#38) for the sound.
- **Games: a right answer is green, not red** — spec [#48](https://github.com/bambozya/lahga/issues/48), done. (shipped 2026-11-15; one evening, #48): the result
  cards and «من أي لهجة؟» show a right answer in the accent, and red reads as
  wrong. A second colour, `right`, used only for results in the games; wrong
  stays ink, and the emoji line follows (🟩 ⬛ ⬜).
- **Games: nuqtas instead of squares** — spec [#49](https://github.com/bambozya/lahga/issues/49), done. (shipped 2026-11-15; one evening, #49): the result row on
  the cards and the result panels drawn with the nuqta, filled for a used
  attempt and open for one never reached. The share text stays emoji. Check
  first that six in a row still read as a score at preview size.
- **Audio** — spec [#38](https://github.com/bambozya/lahga/issues/38), open. (PLAN.md 6.1, a few days, #38): a short clip recorded in the
  browser for a dialect form, stored in S3-compatible storage, published at
  once and removable by flag. No trigger: pronunciation is the one thing
  Arabic script cannot carry and the first objection dialectologists raised,
  so it does not wait for a contributor count.

### Later, with triggers

- **A third game.** — spec [#37](https://github.com/bambozya/lahga/issues/37), waiting for its trigger. Trigger: B3 is done and the two games bring back more than
  a fifth of their players the next day.
- **Sign in to keep a streak across devices.** — spec [#39](https://github.com/bambozya/lahga/issues/39), waiting for its trigger. Trigger: people ask.

## Distribution

Unchanged from REACH.md, and still not code. The gate is decision 1: Track A
*Now* done, and the miss list habit running. Short video remains the main
channel.

## A suggested order

| Weeks | Work |
|---|---|
| 1 and 2 | Track A *Now*, A1 to A8. C1 in the gaps. |
| 3 | B1, B2, B3. D1. |
| 4 | B4. First review. |
| 5 onward | Alternate: one week content (C2, C3), one week community or product (D2 first). |

If a week goes missing, nothing breaks. Pick up the next item in any track.

## Needs from you

1. **A bucket** for offsite backups, from a host that fits your hosting rule.
   S3-compatible is the only technical requirement. Everything in A1 waits
   for this.
2. **Where the uptime check runs.** It must be outside the netcup server. A
   hosted service you are comfortable with, or the smallest VPS elsewhere
   running Uptime Kuma.
3. **Local midnight for the games:** not now (2026-12-29 review; #36 waits in
   *Later* for players to ask).
4. **The workshop (D3):** decided when D3's trigger fires (2026-12-29 review;
   #29 waits in *Later* for 20 contributors).

None of these blocks A2 to A8 or Track B.

## The review, every four weeks

Half an hour, with four things open: Umami, the search-miss list, the admin
numbers from D1, and this file.

1. Did any trigger under *Later* fire? Move the item to *Next*, and agree
   its acceptance criteria in the spec.
2. Is *Now* empty in a track? Pull from *Next*. An item pulled into *Now*
   needs agreed criteria and no open decision before work starts.
3. Did something on the list stop mattering? Delete it, close its spec with
   the reason, and say so in the log.
4. Write one line in the decision log.
5. Every third review, once a quarter: rotate the credentials listed in
   README.md, "Rotating credentials".

## What is deliberately not planned

A mobile app, new API endpoints (the read API is what already exists,
documented at /api since #67; nothing new until someone asks, decision 23 in
REFERENCE.md), AI content that passes for checked (drafts are openly
labelled «مسودة آلية» and speakers correct them, decision 1 in REFERENCE.md;
no new drafting waves until correcting is used, decision 11), paid
acquisition, a newsletter, Redis or any second service in front of the app,
a rewrite of the classless CSS into a component library, component tests,
and an i18n layer. The site is Arabic only, and inline Arabic strings are the
right amount of machinery for that.

## Decision log

Newest first. One line each.

- 2027-01-02. A11 (#84) added to Track A *Now*: the «Scope review» ticks
  are checked, after #83 merged with its boxes empty. A separate required
  check, ticks only from someone with write access, and only after the
  latest push, whose time comes from GitHub's own run record rather than a
  commit date anyone can set.
- 2027-01-02. A10 (#80) closed: the «Scope review» checklist shipped in
  PR #81. Closed before its live check, which the next merged PR makes.
- 2027-01-02. A10 (#80) added to Track A *Now*: every pull request is
  reviewed against its spec, because a file-path check can't say whether a
  change stays within what the spec asks. The maintainer does it with a
  «Scope review» checklist in the PR template. An AI review in CI was built
  and dropped the same day: it would cost money on every PR.
- 2027-01-02. B7 (#79) added to Track B *Now*: a standing spec for roadmap
  and docs upkeep, so keeping the documents true stays cheap under the spec
  rule (#78). The same day, the `spec` check was made to enforce its scope.
  A spec labelled `docs-only` covers only `docs/**` and README.md, because
  a spec that never closes could otherwise be named for anything.
- 2027-01-02. A9 (#78) added to Track A *Now*: a CI check that every change
  names its spec. Its decisions come first, above all whether direct pushes
  to `main`, which is how almost all work arrives, are checked too.
- 2027-01-02. «What is deliberately not planned» brought up to date. A public
  API is no longer excluded: the read API exists, documented at /api (#67),
  and what stays excluded is new endpoints. «AI-written content» becomes AI
  content that passes for checked: since 2026-12-26 drafts are openly
  labelled and corrected by speakers (REFERENCE.md).
- 2027-01-02. Lahga is spec-driven. Every item is a GitHub issue labelled
  `spec`, with Spec, Plan and Tasks (CONTRIBUTING.md). All 72 issues were
  rewritten that way: closed ones with a status line, and a criterion ticked
  only where its proof was recorded. In this file each item now links its
  spec and says where it stands, and «Done when» reads «Acceptance criteria,
  in short». The full list is in the issue.
- 2027-01-02. C1 (#22) is done and closed. Every active word has a
  definition: 137 went live as revisions, the last three once their sense was
  decided (يعلم «teaches», يصدق «believes», دوامة «whirlpool»), and رأس got
  none because it was retired. `check-variety` passes on the live export, with
  0 of 2,306 words flagged and 4 kept on purpose: رأس، يسلق، رقبة and فيسع
  were retired, and فديتك بروحي was folded into «روحي فداك» (`merge-words`).
  Examples stay with C3 (#24).
- 2027-01-01. C1 (#22): the tidy step cleared 3 definitions and 147 meanings
  that only repeated their word, each as a revision. `check-variety` on the
  live export flags 9 words: four real splits go on a keep list with the
  reason (`scripts/lib/variety-keep.json`), five are left to fix or retire.
  No proverbs on the site or in the sayings file, so none are marked; they
  wait for #26 as new content. Definitions for the 138 words without one are
  drafted as short MSA glosses, and a new admin step (`definitions:apply`)
  writes only the ones the maintainer has checked, and only where a word has
  none.
- 2026-12-30. C6.1 (#70) shipped in 6ed0490 and #70 is closed: the add form
  links an existing entry to a second word instead of making a duplicate,
  and admins and moderators fold a duplicate entry into another from the
  word page («دمج»), with a dry run first. Creating a new word with a form
  still makes a new entry without asking.
- 2026-12-30. C6 (#46): the model-reviewer pass is done the same day. 274
  spellings written live through `coda:apply`, 177 forms kept on purpose,
  127 flags left (7 the reviewer could not settle, 120 for a person). Every
  accepted answer was read before applying; seven were corrected, because the
  reviewer cut a phrase, added an article, turned «گتلك» into «قتلك», swapped
  a /g/ from ج for the Standard Arabic word, or named a root its own spelling
  contradicted («يگدم», from قضم, written يقدم).
- 2026-12-30. #70 joins C6 as C6.1: link an existing entry to another word
  and fold a duplicate entry into it, so the 39 spelling merges are one step
  each. Homographs stay two entries, and `coda:apply` never folds on its
  own.
- 2026-12-30. CODA\* spelling (#46) is back in *Now* the same day, as C6 in
  Track C, restated. A re-run on the live export finds 556 flags on 537
  forms. The 486 on AI drafts go to the model reviewer in batches; what it
  accepts is applied as a revision, with the old spelling kept as a variant,
  and the line stays a draft. The 70 on cited or confirmed lines are settled
  by a person. The rules misfire (توه is not توة), so nothing is applied
  without a verdict.
- 2026-12-30. C1 (#22) restated for the 2,311-word site:
  - Definitions for the 135 words that have none.
  - The proverbs marked.
  - `check-variety` run on the live export.

  Examples move to C3 (#24), since examples are never invented. CODA\*
  spelling (#46) is paused by the maintainer and moves to *Later*. Its code
  is live, but the review pass over 477 flagged forms has not started.
- 2026-12-30. The cite button is «المرجع», not «استشهد», which also reads as
  martyrdom (decision 22, #65).
- 2026-12-30. R5.1 (#63) shipped through #68, an outside contribution: a
  line's `/c/<id>` follows its word through a slug reset or a merge, and
  `words.merged_into` records where a merged word went. #69 joins R5 in
  *Now*: backfill `merged_into` for the merges made before #68.
- 2026-12-29. The #62 decisions (R5) are taken and recorded as decisions 20
  to 23 in REFERENCE.md:
  - Lines go into the JSON-LD as schema.org `Claim` objects (the
    maintainer's choice over a `DefinedTerm` per line), beside the existing
    `DefinedTerm`.
  - Each line has a permanent address, `/c/<id>`, that redirects to its
    anchor.
  - «استشهد» gives an Arabic line and BibTeX.
  - The read API is the existing endpoints, documented.

  #62 is split into #63 to #67.
- 2026-12-29. First review (#41), three months after the roadmap was written,
  and without Umami. Figures over the last four weeks:
  - 7 accounts besides the maintainer's and the site's; 1 new.
  - 2 contributors ever, with 2 entries; none in the four weeks.
  - 0 member votes, and 0 guest answers ever.
  - No flags or proposals.
  - The miss list was handled once (269 misses, the week of 12-21), not
    weekly.
  - 2,311 words: 1,454 without an example, 135 without a definition.

  No *Later* trigger fired. Tracks A, B and D had an empty *Now*.
  Decisions:
  - R5 «What machines get» goes into *Now* as an umbrella (#62), to be split
    into tickets; R2 stays in *Next*.
  - Small debts (#12) goes into *Now*.
  - D2 and «My dialect» are closed and continue in R2 and R3 (#28, #35).
  - D3 moves to *Later*, trigger: 20 contributors (#29).
  - Local midnight: not now, *Later*, trigger: players ask (#36).
  - #40 is closed.
  - Track C's «nothing is AI-written» is retired.

  Credential rotation is due: a quarter has passed. Next review around
  2027-01-26.
- 2026-12-29. Status and source on every line shipped (#58, R1.4; 9af08d3,
  8c5b7f4). Word and form pages mark each line with a hollow, full or
  half-filled nuqta and a short label. The source opens in a `<details>`
  under the label; for an AI draft it reads «صاغها نموذج لغوي.», shortened
  by the maintainer. Fixed on the way: Nuxt fetched a `_payload.json` for
  cached pages at a double-encoded Arabic address, which 404'd. Pages then
  hydrated without their data, and the yes/no question never appeared on a
  word page opened directly. `payloadExtraction` is now off. With #55 to #59
  done, R1 is finished.
- 2026-12-28. The #58 decisions (R1.4) are taken as recommended, and recorded
  as decisions 16 to 19 in REFERENCE.md: the ticket's wording for the
  statuses; drafts stay quiet while checked lines are labelled; a
  half-filled nuqta marks a disputed line; the source opens under the
  status in a `<details>`.
- 2026-12-28. Status rule shipped (#57, R1.3, 8613ef7). `claimStatus` in
  shared/utils/claims.ts works out each line's status. The word, form and
  dialect APIs and the data export carry the status and source of every line.
  The importer now takes the draft mark from the source kind. Form pages stay
  indexable with drafts (decision 12), which spared about 6,400 of the 8,052
  indexed /f/ pages. `claim-marks --commit` marked 18,536 live AI lines that
  nobody had confirmed and took the mark off 12 Wiktionary lines. Live lines
  afterwards: draft 24,421 (89%), cited 2,935, confirmed 17, disputed 0. The
  quiz pool fell from 1,883 words to about 243, and the /check bars to near zero.
- 2026-12-28. The three #57 decisions (R1.3) are taken as recommended, and
  recorded as decisions 13 to 15 in REFERENCE.md: lexicon lines are cited at
  once; the thresholds stay at two net to confirm and 2+2 to dispute; AI
  lines nobody confirmed become drafts. Live counts that day: 2,935 lexicon
  lines, 24,434 AI lines (5,885 marked), 17 lines with any vote, 15 staff
  confirmations.
- 2026-12-28. Sources backfilled (#56, R1.2): `backfill-sources --commit`
  ran against lahga.fyi and gave all 30,799 open links a source (18 had one
  already), so no link is left without one. Live lines: Claude 24,352,
  Wiktionary 2,159, Maknuune 758, ChatGPT 64, Peace Corps Jordan 18,
  contributors 3, unknown 1. 2,943 links that are in no seed file and no
  lexicon count as AI; 27 are `unknown` because several files have the
  form, and only one of them is live (عصفور · palestinian, #9149). The
  report is in docs/seed/candidates/backfill-sources-2026-12-28.txt, local only.
- 2026-12-27. Deploys wait for tests (#9) shipped: CI's `deploy` job runs on
  a push to main once `check` passes, asks Coolify's API to deploy (repository
  secret `COOLIFY_TOKEN`, deploy and read only), waits for the build and
  checks /api/health; it skips when main has moved on, since Coolify builds
  the latest main. The GitHub push webhook to Coolify is switched off, not
  deleted. First run on 748ede0 finished in about 45 seconds.
- 2026-11-16. /check list (#54): `heading` on a row of dialectProgress when a
  dialect has others under it and fewer forms of its own than the largest
  of them; the page draws no bar or count for it, and keeps the link while
  it has drafts to ask about. Summing sub-dialects into the main bar stays
  decided against.
- 2026-11-15. «هل تُقال هكذا؟» as rounds (D6, #51) shipped: CHECK_ROUND = 10,
  a round kept in the browser through useGameProgress (`lahga-check`), one
  finished round a day for the streak; /api/check returns every dialect with
  forms as a tree (`depth`, `n` still asked, `checked`, `total`;
  shared/utils/check.ts), and the bar is checked of total, so it counts
  forms from human sources as checked from the start. A settled draft is
  green (`right`), and «تراجع» is not offered on it, since a settled draft is
  never reopened. Fixed on the way: the page never asked for more cards
  after «نعم» or «لا». The entry's icon on /games replaced with Material's
  `rule` (#53); the old path was no icon at all.
- 2026-11-15. Games (#48, #49) shipped: `right` (green, #2f6b3a / #7fd08a)
  in shared/tokens.ts and `--right` in main.css, used by the games alone for
  a right answer; wrong is ink, red is never a result colour. Both share
  cards and both result panels draw the result as a row of nuqtas
  (NUQTA_PATH in shared/tokens.ts, the same path as the CSS masks, checked by
  the palette test), filled or open; share text 🟩 ⬛ ⬜.
- 2026-11-15. Spelling house style (#46) shipped: /spelling, one screen of
  the CODA\* rules that decide most cases, linked from the add and edit
  forms, the about page («الكتابة والنطق» rewritten), the pronunciation page
  and the dataset card; `shared/utils/coda.ts` checks four of the rules
  (گ ڨ ݣ for ق, ت د ض ز for ث ذ ظ ق when the dictionary knows the
  etymological spelling, final ه for ة, ما glued to a verb) and
  `npm run coda:flags` lists every form on the site that breaks one, with
  the suggested spelling. The review pass over the flagged forms is content
  work in batches, each change a revision; the old spelling goes under
  «كتابات أخرى» (#43) when people write it.
- 2026-11-15. «هل تُقال هكذا؟» (D5, #50) shipped: public /check queue of
  drafts, one card at a time, answers through the existing
  PUT /api/links/[id]/answer; turned-down drafts (shared/utils/drafts.ts,
  −CONFIRM_SCORE) leave the queue and appear on /review; CHECK_BATCH = 10,
  guest answers 240/hour; listed on /games as help, in the sitemap; privacy
  page updated.
- 2026-11-15. Other spellings (#43) shipped: `entry_spellings` (migration
  0020, trigram-indexed like entries.form_normalized), at most MAX_SPELLINGS
  per entry, taken as one comma-separated line in the add and edit forms and
  as a list in the API and the importer; a new entry whose form is a listed
  spelling of an existing one is a duplicate; search, the form pages and the
  duplicate check match them; shown as «وتُكتب أيضاً»; in JSON, CSV and the
  Hugging Face snapshot. Unblocks #46.
- 2026-11-15. Pronunciation in writing (#45) shipped: `pronunciation` on
  entries in CAPHI, the inventory from the CODA\* paper's Figure 2 in
  shared/utils/caphi.ts, refused at input when a symbol is not in it; shown
  under the form on the word and form pages; in the JSON, the CSV and the
  Hugging Face snapshot; symbol table and rules at /pronunciation, linked
  from the add and edit forms and the about page. Existing forms carry none
  yet: speakers write them.
- 2026-10-31. Short vowels (#47) shipped the same day: `form_vocalized` on
  entries, shown wherever a form is a title, asked for in both forms,
  validated to strip back to the bare form, in both exports; the 3,000
  forms that already carried harakat inside `form` are split by the
  migration. Haseeb Shehadeh (Helsinki) asked for the same thing on the list.
- 2026-10-31. Nesrine Basheer (UBC) asked on ARABIC-L for short vowels on
  forms, for learners; #47 added to *Next* and promised in reply.
- 2026-10-31. Nizar Habash answered the ARABIC-L post with the CODA\*/CAPHI
  guidelines; the reply promised to adopt them. #46 (canonical spelling) and
  #45 (CAPHI field) added to *Next*; #43 reframed: the main form is
  canonical, the others are variants. Decision 8 taken the same day: ق
  canonical, گ/ڨ variants.
- 2026-10-22. Audio (#38) moves from *Later* to *Next* without its trigger
  of 20 active contributors: the maintainer's call, on the AIDA feedback.

- 2026-10-21. D1 (#27), C5 (#44) and A7 (#7) shipped. Also fixed: the
  stretched card link covered every button and link inside a card for
  signed-in users (approve and reject on proposals, edit, delete, flag), so
  controls now sit above it (e33e79d). A3 is down to the error emails.
- 2026-10-21. Feedback from the AIDA group: C5 (#44) and other spellings
  (#43) added to *Next*; the pronunciation gap is noted on Audio (#38) for
  the next review.

- 2026-09-27. Core words identical across dialects stay off the site for
  now; they are kept ready in the retired seed files (Track C, Later).
- 2026-09-25. Seed data files leave the repository and its history, and the
  same day the notes under docs/seed follow them. The seed lives on the
  maintainer's machine and in the live database.
- 2026-09-24. Roadmap mirrored as GitHub issues #1 to #41, one per item,
  milestones Now / Next / Later, one label per track.
- 2026-09-24. Code licensed AGPL-3.0; content stays CC BY-SA 4.0.
- 2026-09-24. Language-model drafts allowed for the seed, under conditions
  (seed/SOURCES.md): the maintainer reads every draft, check-variety passes,
  no example is ever invented. Amends "nothing is AI-written" under Track C.
- 2026-09-23. The two questions under "Needs from you" that gate A1 and A3
  are answered: backups go to a Scaleway bucket in Paris (2026-09-22), the
  uptime check is a Cloudflare Worker in ops/uptime (2026-09-23). A1, A2, A4
  and A5 shipped on 2026-09-22; A3's error emails are still open.
- 2026-09-21. Roadmap written. Tracks replace phases; foundation before
  growth; sub-dialects left to the community; game self-cheating accepted.
