# Data model

Everything users create is a separate, votable row. Authors may edit and delete
their own rows, but nothing is lost: every create and edit writes a row to
`revisions`, and deletes only set `status = deleted`. A row that other people
have built on (examples, links, votes) can no longer be deleted by its author.

## Tables

### dialects
Reference data, seeded, editable by admins only.

| column     | type      | notes                                  |
|------------|-----------|----------------------------------------|
| id         | int pk    |                                        |
| slug       | text uniq | latin, for URLs only (e.g. `egyptian`) |
| name_ar    | text      | displayed name, Arabic                 |
| description_ar | text null | changed through `proposals`        |
| parent_id  | int null  | null for top-level groups              |
| sort_order | int       |                                        |
| active     | smallint  | 0 hides a dialect (the historical ones) |

### words
The MSA hub. One row per concept.

| column              | type       | notes                                     |
|---------------------|------------|-------------------------------------------|
| id                  | int pk     |                                           |
| headword            | text       | MSA form as written, with optional tashkeel |
| headword_normalized | text idx   | see normalisation rules in PROJECT.md     |
| slug                | text uniq  | the headword made URL-safe, set once at creation, never regenerated |
| definition          | text null  | MSA definition; empty when the headword defines itself |
| kind                | enum       | word, phrase, proverb                     |
| created_by          | int fk users |                                         |
| created_at          | timestamptz |                                          |
| score               | int        | denormalised vote total, recomputed       |
| status              | enum       | active, hidden, deleted                   |

Two rows may share a headword (homonyms). Duplicate concepts are resolved by
votes and later by a merge tool.

### entries
A dialect's word for a concept.

| column           | type         | notes                                   |
|------------------|--------------|-----------------------------------------|
| id               | int pk       |                                         |
| dialect_id       | int fk       | may point at a group or a sub-dialect   |
| form             | text         | the dialect word, Arabic script, no harakat (canonical, searchable, the form page's address) |
| form_vocalized   | text null    | the same word with its harakat (يِغَنِّج); stripped of them it must equal `form` |
| pronunciation    | text null    | how it is said, in CAPHI (`d i l w a 2 t i`); symbols from shared/utils/caphi.ts only |
| form_normalized  | text idx     |                                         |
| meaning          | text null    | only when the dialect word means something narrower than the headword |
| notes            | text null    | register, connotation, origin           |
| created_by       | int fk users |                                         |
| created_at       | timestamptz  |                                         |
| score            | int          |                                         |
| status           | enum         |                                         |

An entry is created standalone. Its connection to one or more words lives in
`word_entry_links`, so that linking is a user action and votable, and so one
dialect form can map to several MSA concepts (polysemy).

### entry_spellings
The other ways one entry's form is written (#43). `entries.form` is the
canonical spelling and the form page's address; a search or a form-page
request for any spelling here leads to that entry.

| column          | type         | notes                                          |
|-----------------|--------------|------------------------------------------------|
| id              | int pk       |                                                |
| entry_id        | int fk       | cascades on delete                             |
| form            | text         | bare, like `form`; never equal to it           |
| form_normalized | text idx     | btree + trigram, as entries.form_normalized    |

Unique on (entry_id, form_normalized). At most MAX_SPELLINGS per entry
(shared/config/rules.ts); the list is replaced whole on every edit and stored
in the entry's revision as `spellings`.

### word_entry_links
The cross-dialect graph.

| column      | type         | notes                                 |
|-------------|--------------|---------------------------------------|
| id          | int pk       |                                       |
| word_id     | int fk       |                                       |
| entry_id    | int fk       |                                       |
| created_by  | int fk users | the user who proposed the link        |
| created_at  | timestamptz  |                                       |
| score       | int          |                                       |
| status      | enum         |                                       |
| needs_review | boolean     | true: a language-model draft nobody has checked yet |
| source_id   | int fk sources | where the claim came from; every link has one since #56 |
| unique (word_id, entry_id) |

`needs_review` sits on the link, not the entry, because the same form can be
right under one headword and a guess under another. The importer sets it on
every new link from a `model` source and on none from a lexicon (#57);
`/api/admin/review-marks` and `/api/admin/claim-marks` set it on links
already there; two net upvotes clear it (a guest's answer
counting half, see `guest_votes`), as does a «yes» from an admin, a moderator
or an expert in that dialect (`dialect_experts`). Drafts show an outlined dot
and are listed at `/review`.

`source_id` is set by every path that creates a link: the importer gives
each new link the source the seed file names at the top, and a link made on
the site gets the `contributors` row, with `created_by` naming the account. A
link that already exists keeps its source when a later file repeats it.

A link's status (draft, confirmed, cited, disputed or retired) is not stored.
`claimStatus` in `shared/utils/claims.ts` works it out from the source's
kind, `needs_review`, `status` and the votes and guest votes on the link.
The word, form and dialect APIs return it with the source on every line,
and so does the data export (`status`, `line_source`).

A word page shows the entries of its active links, grouped by top-level
dialect and ordered as described under Ranking. A score threshold with a
collapsed "suggested" section was planned and is not built.

### sources
Where a line came from (#55, R1.1 in `docs/REFERENCE.md`). One row per
source; the rules live in `shared/utils/sources.ts`.

| column     | type        | notes |
|------------|-------------|-------|
| id         | int pk      | |
| slug       | text unique | how a seed file names a source already here: `maknuune`, `claude-2026-09` |
| kind       | enum        | `dictionary`, `wiki`, `model`, `contributor`, `unknown` |
| name       | text        | as a reader sees it: «ذكاء اصطناعي، أيلول ٢٠٢٦» for any model |
| url        | text        | optional |
| licence    | text        | required for a dictionary or a wiki |
| model      | text        | `model` only: Claude, ChatGPT |
| drafted_on | text        | `model` only: `YYYY-MM` or `YYYY-MM-DD` |
| created_at | timestamptz | |

A seed file's `source` is a slug of a row here, or a full definition the
importer adds the first time it sees it; a definition that disagrees with the
stored row is refused. One row per model per month (`modelSource`), so every
file drafted with the same model that month shares a label. `contributors`
is created by migration 0021 and is for the site's own links only; seed files
may not use it or `unknown`. A model's lines read «ذكاء اصطناعي» whatever the
model (`AI_NAME`, decided 2026-12-27); `model` keeps which one it was. Links
older than #55 were filed by `npm run backfill-sources` (#56): a line an open
lexicon lists in its own raw data goes to that lexicon, even when an AI file
drafted it first; every other line from the seed files, or made by the
importer, as drafted by AI (`claude`, `chatgpt`, undated); a person's own line
under `contributors`; and what nothing explains under `unknown`.

### examples

| column      | type         | notes                                    |
|-------------|--------------|------------------------------------------|
| id          | int pk       |                                          |
| entry_id    | int fk       |                                          |
| text        | text         | sentence in the dialect                  |
| gloss       | text null    | optional rendering in MSA                |
| created_by  | int fk users |                                          |
| created_at  | timestamptz  |                                          |
| score       | int          |                                          |
| status      | enum         |                                          |

### revisions

The history of every user-generated row. `data` holds the content fields after
the change (for a delete, `{"status": "deleted"}`). Revision 1 is the creation.

| column      | type        | notes                                     |
|-------------|-------------|-------------------------------------------|
| id          | int pk      |                                           |
| target_type | enum        | word, entry, link, example                |
| target_id   | int         |                                           |
| revision_no | int         | unique with target_type + target_id       |
| data        | jsonb       | content after the change                  |
| author_id   | int fk null |                                           |
| reason      | text null   | optional, entered by the editor           |
| created_at  | timestamptz |                                           |

`words`, `entries`, `word_entry_links` and `examples` also carry `updated_at`,
and `words` has `kind` (word, phrase, proverb; default word).

### votes
One table for all targets.

| column       | type        | notes                                        |
|--------------|-------------|----------------------------------------------|
| id           | bigint pk   |                                              |
| target_type  | enum        | word, entry, link, example                   |
| target_id    | int         |                                              |
| value        | smallint    | +1 or -1                                     |
| user_id      | int fk      | only logged-in, verified users vote          |
| created_at   | timestamptz |                                              |
| updated_at   | timestamptz | changes when the vote flips                  |
| unique (target_type, target_id, user_id) |

Authors cannot vote on their own rows. Visitors without an account can only
answer drafts, through `guest_votes` below. Each content table carries `upvotes`,
`downvotes` and `score` (= up − down), recomputed from this table on every
vote so they never drift. A `weight` column will be added when reputation
lands; until then every vote weighs 1.

### guest_votes
A visitor's «yes» or «no» on a draft link (`needs_review`), without an
account. It counts half a member's vote (`GUEST_WEIGHT` in
`shared/config/rules.ts`).

| column     | type        | notes                                            |
|------------|-------------|--------------------------------------------------|
| id         | int pk      |                                                  |
| link_id    | int fk      | deleted with the link                            |
| voter      | text        | keyed hash of IP address + this link, nothing more |
| value      | smallint    | +1 or -1                                         |
| created_at, updated_at | timestamptz |                                  |
| unique (link_id, voter) |

No cookie and no address are kept. Because the hash includes the link, two
answers by the same visitor on two drafts cannot be tied together.

### flags

| column       | type        | notes                                 |
|--------------|-------------|---------------------------------------|
| id           | int pk      |                                       |
| target_type  | enum        |                                       |
| target_id    | int         |                                       |
| reason       | enum        | offensive, wrong_dialect, wrong_link, spam, other |
| comment      | text null   | Arabic script                         |
| user_id      | int fk      | the reporter                          |
| created_at   | timestamptz |                                       |
| resolved_at  | timestamptz null | set by the admin who handled it  |
| resolved_by  | int fk null |                                       |
| resolution   | enum null   | dismissed, hidden, deleted            |

One open flag per user per item.

### users

| column        | type        | notes                                      |
|---------------|-------------|--------------------------------------------|
| id            | int pk      |                                            |
| email         | text uniq   |                                            |
| display_name  | text        | Arabic script enforced                     |
| role          | enum        | user, moderator, admin                     |
| reputation    | int         | 0 for now; reserved for the future system  |
| password_hash | text null   | null for provider-only accounts (Google)   |
| email_verified_at | timestamptz null | set by the verification link or by Google |
| avatar_url    | text null   |                                            |
| bio           | text null   | Arabic script enforced                     |
| last_seen_at  | timestamptz null | updated on login                      |
| deleted_at    | timestamptz null | see below                             |
| banned_at     | timestamptz null | set by an admin; blocks login and actions |
| ban_reason    | text null   | shown to the user when they try to log in  |
| created_at    | timestamptz |                                            |

Deleting an account keeps the row and anonymises it (email becomes
`deleted-<id>@lahga.invalid`, display_name «مستخدم محذوف», everything personal
nulled, `deleted_at` set). Content stays attributed to the row, so other
people's examples and votes on it survive.

### dialect_experts
A member an admin trusts to speak for a dialect. Their «yes» under a draft in
that dialect confirms it on its own, and a form they add in it starts out
confirmed (`server/utils/experts.ts`). Expertise in a region (مصري) covers the
cities inside it (قاهري), not the other way round. Granted on
`/settings/admin/users`.

| column     | type        | notes                         |
|------------|-------------|-------------------------------|
| id         | int pk      |                               |
| user_id    | int fk      |                               |
| dialect_id | int fk      |                               |
| granted_by | int fk null | the admin                     |
| created_at | timestamptz |                               |
| unique (user_id, dialect_id) |

### oauth_accounts

One row per linked provider login. Sign-in with a provider whose email matches
an existing account links to it instead of creating a second account.

| column           | type        | notes                              |
|------------------|-------------|------------------------------------|
| id               | int pk      |                                    |
| user_id          | int fk      |                                    |
| provider         | text        | google, later gitlab, facebook, …  |
| provider_user_id | text        | unique with provider               |
| created_at       | timestamptz |                                    |

### email_tokens

Single-use links for email verification and password reset. The link carries
a random 32-byte token; the table stores only its SHA-256, so a database leak
does not hand out working links.

| column     | type        | notes                                         |
|------------|-------------|-----------------------------------------------|
| id         | int pk      |                                               |
| user_id    | int fk      |                                               |
| purpose    | enum        | verify, reset                                 |
| token_hash | text uniq   |                                               |
| expires_at | timestamptz | one hour after issue                          |
| used_at    | timestamptz null | set on use; issuing a new token also voids older ones of the same purpose |
| created_at | timestamptz |                                               |

### proposals

Changes that need an admin's approval, one mechanism for all of them. Today a
dialect's description; later new dialects.

| column     | type        | notes                                        |
|------------|-------------|----------------------------------------------|
| id         | int pk      |                                              |
| kind       | enum        | dialect_description, new_dialect             |
| target_id  | int null    | the dialect for dialect_description          |
| data       | jsonb       | e.g. `{"descriptionAr": "..."}`              |
| author_id  | int fk      |                                              |
| status     | enum        | pending, approved, rejected                  |
| decided_by | int fk null |                                              |
| decided_at | timestamptz null |                                         |
| note       | text null   | the admin's word to the proposer             |
| created_at | timestamptz |                                              |

One pending proposal per user per target. Approval applies the change; the
dialect page credits the author of the latest approved description.

### moderation_log

Every admin action, on record: actor, action, target type and id, reason,
time. Actions in use: hide, restore, delete, revert, resolve_flag, approve,
reject, ban, unban, confirm, grant_expert, revoke_expert, import, merge,
prune, tidy, delete_search_miss.

### daily_puzzles

One row per day for the daily game «كلمة اليوم». An admin can set a word for
a coming day ahead of time at `/settings/admin/daily`; a day without one gets
the most divergent word not used before, picked on the day's first request.

| column       | type        | notes                                          |
|--------------|-------------|------------------------------------------------|
| id           | int pk      |                                                |
| date         | text uniq   | YYYY-MM-DD                                     |
| word_id      | int fk      |                                                |
| reveal_order | jsonb       | entry ids, most divergent first, one per group |
| created_at   | timestamptz |                                                |

When the game reads a puzzle it drops forms hidden since it was picked and
stops at `REVEALS` (`shared/config/rules.ts`), so changing that number also
shortens puzzles already stored.

### dialect_quiz_rounds

Three rounds a day for «من أي لهجة؟». Fixed at creation so every player sees
the same round and a reload does not reshuffle the choices. The answer is a
dialect group, never a sub-dialect.

| column           | type        | notes                                      |
|------------------|-------------|--------------------------------------------|
| id               | int pk      |                                            |
| date             | text        | unique with slot                           |
| slot             | smallint    | 1, 2 or 3                                  |
| entry_id         | int fk      | the form shown                             |
| word_id          | int fk      |                                            |
| correct_group_id | int fk dialects |                                        |
| choice_group_ids | jsonb       | four dialect ids in the order shown        |
| created_at       | timestamptz |                                            |

### search_misses

What people searched for and found nothing. One row per normalised term,
counted up on every miss, so it reads as the list of what to seed next. Read
at `/settings/admin/search-misses`.

| column           | type        | notes                                  |
|------------------|-------------|----------------------------------------|
| id               | int pk      |                                        |
| term             | text        | as typed, for display                  |
| term_normalized  | text uniq   |                                        |
| count            | int         |                                        |
| reports          | int         | searches that found words, where the searcher said none was the one meant |
| last_searched_at | timestamptz |                                        |
| created_at       | timestamptz |                                        |

### search_miss_events
Each miss once more, as it happened, so the list above can tell a person in
Cairo from a crawler in a data centre. Never the IP address and never an
account: country and network are looked up from the IP and the IP is dropped,
and `visitor` is a hash that changes every day. Kept 90 days
(`server/utils/searchVisitor.ts`); the counters on `search_misses` stay.

Columns: `miss_id`, `at`, `country`, `asn`, `network`, `visitor`, `device`,
`os`, `browser`, `lang`, `timezone`, `referrer` (host only), `via` (app, page
or api), `signed_in`, `bot` (why it looks automated, or null), `kind` (miss
or report).

## Kept in the browser, not here

The games need no account, so a player's results, streak and round in
progress live in their browser's localStorage (`app/composables/useGameProgress.ts`,
keys `lahga-daily` and `lahga-dialect-quiz`), as does the chosen theme. The
stored game shape is versioned; to change it, raise `VERSION` there and extend
`migrate()`.

## Ranking

Entries inside a word page are ordered by the Wilson lower bound of their
votes, so a new, well-received entry can overtake an old one with many mixed
votes; regions are ordered by their best entry (`server/utils/ordering.ts`).
The front page shows a random handful of words that have forms; a search
orders exact headword matches first, then prefix matches, then by trigram
similarity, then by score.

## Input validation

All content fields (headword, definition, form, meaning, notes, example text,
gloss, display_name) must match:

- allowed: Arabic block U+0600–U+06FF, Arabic Supplement U+0750–U+077F,
  Arabic Extended-A U+08A0–U+08FF, Arabic Presentation Forms are normalised
  away, ASCII and Arabic digits, whitespace, and common punctuation
- rejected: any Latin letter (a–z, A–Z)

This is the mechanical form of the "Arabic script only" rule
(`isArabicOnly` in `shared/utils/arabic.ts`). It accepts the letters dialect
writers add for sounds Standard Arabic lacks: گ ڨ ݣ ڭ چ ڤ پ.
