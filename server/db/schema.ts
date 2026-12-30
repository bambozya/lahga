import {
  type AnyPgColumn, pgTable, pgEnum, serial, bigserial, integer, smallint, text, boolean, timestamp, jsonb, uniqueIndex, index,
} from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { SOURCE_KINDS } from '../../shared/utils/sources'

// ---------- enums ----------

export const contentStatus = pgEnum('content_status', ['active', 'hidden', 'deleted'])
export const voteTarget = pgEnum('vote_target', ['word', 'entry', 'link', 'example'])
export const flagReason = pgEnum('flag_reason', ['offensive', 'wrong_dialect', 'wrong_link', 'spam', 'other'])
export const userRole = pgEnum('user_role', ['user', 'moderator', 'admin'])
export const emailTokenPurpose = pgEnum('email_token_purpose', ['verify', 'reset'])
export const wordKind = pgEnum('word_kind', ['word', 'phrase', 'proverb'])
export const flagResolution = pgEnum('flag_resolution', ['dismissed', 'hidden', 'deleted'])
export const proposalKind = pgEnum('proposal_kind', ['dialect_description', 'new_dialect'])
export const proposalStatus = pgEnum('proposal_status', ['pending', 'approved', 'rejected'])
export const sourceKind = pgEnum('source_kind', SOURCE_KINDS)

// ---------- users ----------

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  role: userRole('role').notNull().default('user'),
  reputation: integer('reputation').notNull().default(0),
  // null for accounts that only ever logged in through a provider (Google, …)
  passwordHash: text('password_hash'),
  // When the password was last set, by the reset link or in settings (#12). A
  // session cookie that logged in before this is no longer honoured
  // (sessionOutdated, server/utils/sessionAge.ts): sessions are sealed cookies
  // with no server-side list, so this is how «end every other session» works.
  passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  avatarUrl: text('avatar_url'),
  bio: text('bio'),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  // Set when the account is deleted. The row stays, anonymised, so content keeps its author id.
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  // Set by an admin. A banned user cannot log in or act; their content stays as it is.
  bannedAt: timestamp('banned_at', { withTimezone: true }),
  banReason: text('ban_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// ---------- oauth accounts: one row per linked provider login ----------

export const oauthAccounts = pgTable('oauth_accounts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  provider: text('provider').notNull(), // 'google', later 'gitlab', 'facebook', …
  providerUserId: text('provider_user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('oauth_accounts_provider_unique').on(t.provider, t.providerUserId),
  index('oauth_accounts_user_idx').on(t.userId),
])

// ---------- email tokens: single-use links for verification and password reset ----------

export const emailTokens = pgTable('email_tokens', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  purpose: emailTokenPurpose('purpose').notNull(),
  tokenHash: text('token_hash').notNull().unique(), // sha256 of the token in the link
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  index('email_tokens_user_idx').on(t.userId),
])

// ---------- dialects (reference data, two-level tree) ----------

export const dialects = pgTable('dialects', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  descriptionAr: text('description_ar'),
  parentId: integer('parent_id').references((): any => dialects.id),
  sortOrder: integer('sort_order').notNull().default(0),
  active: smallint('active').notNull().default(1),
})

// ---------- words: the MSA hub ----------

export const words = pgTable('words', {
  id: serial('id').primaryKey(),
  headword: text('headword').notNull(),
  headwordNormalized: text('headword_normalized').notNull(),
  // The headword itself, made fit for a URL (docs/REACH.md, Phase R5) — set
  // once at creation and never regenerated on a later edit, so a link already
  // shared keeps working. Nullable at the schema level only because existing
  // rows need a startup backfill (server/db/index.ts) before every row has
  // one; every code path that creates a word sets it, without exception.
  slug: text('slug').unique(),
  // Retired lines that could not move in a merge still lead to the kept word.
  mergedInto: integer('merged_into').references((): AnyPgColumn => words.id),
  // Optional: a headword like «ماء» defines itself, and a definition nobody
  // needs is a field that keeps a word out of the dictionary (see entries.meaning).
  definition: text('definition'),
  kind: wordKind('kind').notNull().default('word'),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  score: integer('score').notNull().default(0), // upvotes - downvotes, kept in step by /api/votes
  upvotes: integer('upvotes').notNull().default(0),
  downvotes: integer('downvotes').notNull().default(0),
  status: contentStatus('status').notNull().default('active'),
}, t => [
  index('words_headword_normalized_idx').on(t.headwordNormalized),
  // Search (migration 0005): declared here too, so drizzle-kit sees it and never drops it (#12).
  index('words_headword_trgm_idx').using('gin', t.headwordNormalized.op('gin_trgm_ops')),
  index('words_created_by_idx').on(t.createdBy),
])

// ---------- entries: a dialect's word ----------

export const entries = pgTable('entries', {
  id: serial('id').primaryKey(),
  dialectId: integer('dialect_id').notNull().references(() => dialects.id),
  // The bare spelling, without harakat: canonical (one spelling per form),
  // searchable, and what the form page is addressed by.
  form: text('form').notNull(),
  formNormalized: text('form_normalized').notNull(),
  // The same word with its harakat (يِغَنِّج for يغنج), for readers who have
  // never heard it. Optional; stripped of its marks it must equal `form`
  // (splitForm in shared/utils/arabic.ts). Shown wherever the form is a title.
  formVocalized: text('form_vocalized'),
  // How the form is said, in CAPHI (shared/utils/caphi.ts): ASCII symbols
  // with a space between sounds, `d i l w a 2 t i` for دلوقتي. Optional; only
  // symbols from the inventory are accepted. What the script and the harakat
  // cannot carry (a Moroccan short vowel, a Gulf ق said /g/) goes here.
  pronunciation: text('pronunciation'),
  // Optional: the MSA word this entry links to already defines the sense. A
  // meaning is only worth writing when the dialect word says something the
  // headword does not — a narrower use, a different colour.
  meaning: text('meaning'),
  notes: text('notes'),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  score: integer('score').notNull().default(0), // upvotes - downvotes, kept in step by /api/votes
  upvotes: integer('upvotes').notNull().default(0),
  downvotes: integer('downvotes').notNull().default(0),
  status: contentStatus('status').notNull().default('active'),
}, t => [
  index('entries_form_normalized_idx').on(t.formNormalized),
  // Search (migration 0005), declared for drizzle-kit as above.
  index('entries_form_trgm_idx').using('gin', t.formNormalized.op('gin_trgm_ops')),
  index('entries_dialect_idx').on(t.dialectId),
  index('entries_created_by_idx').on(t.createdBy),
])

// ---------- spellings: the other ways a form is written ----------

/**
 * Other spellings of one entry's form (#43): هاد and هد under هدا. `form` is
 * the canonical spelling and the address of the form page; a search or a
 * form-page request for any spelling here lands on that entry. Bare, like
 * `form`; normalised and trigram-indexed (migration 0020) the way
 * entries.form_normalized is, so the one search treats both alike.
 */
export const entrySpellings = pgTable('entry_spellings', {
  id: serial('id').primaryKey(),
  entryId: integer('entry_id').notNull().references(() => entries.id, { onDelete: 'cascade' }),
  form: text('form').notNull(),
  formNormalized: text('form_normalized').notNull(),
}, t => [
  uniqueIndex('entry_spellings_unique').on(t.entryId, t.formNormalized),
  index('entry_spellings_form_normalized_idx').on(t.formNormalized),
  // Search (migration 0020), declared for drizzle-kit as above.
  index('entry_spellings_form_trgm_idx').using('gin', t.formNormalized.op('gin_trgm_ops')),
])

// ---------- sources: where a line came from ----------

/**
 * One row per source (#55, R1.1 in docs/REFERENCE.md): an open lexicon, a
 * wiki, a language model in a given month, or the site's own contributors
 * (shared/utils/sources.ts). Every link made from now on points at one; a seed
 * file names its source at the top, and the importer refuses one that does
 * not. `slug` is how a seed file refers to a row already here.
 */
export const sources = pgTable('sources', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  kind: sourceKind('kind').notNull(),
  name: text('name').notNull(), // as a reader sees it: «ذكاء اصطناعي، أيلول ٢٠٢٦»
  url: text('url'),
  licence: text('licence'),
  model: text('model'), // kind 'model' only: Claude, ChatGPT …
  draftedOn: text('drafted_on'), // kind 'model' only: 'YYYY-MM' or 'YYYY-MM-DD', as daily_puzzles.date is a string
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// ---------- links: the cross-dialect graph ----------

export const wordEntryLinks = pgTable('word_entry_links', {
  id: serial('id').primaryKey(),
  wordId: integer('word_id').notNull().references(() => words.id),
  entryId: integer('entry_id').notNull().references(() => entries.id),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  score: integer('score').notNull().default(0), // upvotes - downvotes, kept in step by /api/votes
  upvotes: integer('upvotes').notNull().default(0),
  downvotes: integer('downvotes').notNull().default(0),
  status: contentStatus('status').notNull().default('active'),
  // «This form says this word in this dialect» is unconfirmed: a language-model
  // draft nobody has checked yet (docs/seed/LLM-REVIEW.md). The claim lives on
  // the link, not the entry, because the same form can be right under one
  // headword and a guess under another. Set by the importer or
  // /api/admin/review-marks; cleared by two net upvotes on the link (a guest's
  // counting half, guestVotes) or by an admin or moderator
  // (/api/links/[id]/confirm). Everything else counts as checked.
  needsReview: boolean('needs_review').notNull().default(false),
  // Where the claim came from (schema.sources). Null only on links older than
  // #55, until R1.2 fills them in; every code path that creates a link sets it.
  sourceId: integer('source_id').references(() => sources.id),
}, t => [
  uniqueIndex('word_entry_links_unique').on(t.wordId, t.entryId),
  index('word_entry_links_entry_idx').on(t.entryId),
  index('word_entry_links_review_idx').on(t.needsReview),
  index('word_entry_links_source_idx').on(t.sourceId),
])

// ---------- examples ----------

export const examples = pgTable('examples', {
  id: serial('id').primaryKey(),
  entryId: integer('entry_id').notNull().references(() => entries.id),
  text: text('text').notNull(),
  gloss: text('gloss'),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  score: integer('score').notNull().default(0), // upvotes - downvotes, kept in step by /api/votes
  upvotes: integer('upvotes').notNull().default(0),
  downvotes: integer('downvotes').notNull().default(0),
  status: contentStatus('status').notNull().default('active'),
}, t => [
  index('examples_entry_idx').on(t.entryId),
])

// ---------- revisions: the history of every user-generated row ----------
// Every create and edit writes one row with the content fields after the change.
// The live tables hold the current version; this table lets anyone see what changed
// and lets an admin put an older version back.

export const revisions = pgTable('revisions', {
  id: serial('id').primaryKey(),
  targetType: voteTarget('target_type').notNull(),
  targetId: integer('target_id').notNull(),
  revisionNo: integer('revision_no').notNull(),
  data: jsonb('data').notNull().$type<Record<string, unknown>>(),
  authorId: integer('author_id').references(() => users.id),
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('revisions_target_no_unique').on(t.targetType, t.targetId, t.revisionNo),
])

// ---------- votes ----------

// One vote per account per item. Only logged-in users vote (decided 2026-09-18).
export const votes = pgTable('votes', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  targetType: voteTarget('target_type').notNull(),
  targetId: integer('target_id').notNull(),
  value: smallint('value').notNull(), // +1 or -1
  userId: integer('user_id').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('votes_unique_per_user').on(t.targetType, t.targetId, t.userId),
  index('votes_target_idx').on(t.targetType, t.targetId),
])

// A vote on a draft (wordEntryLinks.needsReview) from someone without a
// verified account, which counts half a member's (server/utils/votes.ts). No
// cookie and no address is kept: `voter` is a keyed hash of the IP address and
// this one link (guestVoter), enough to stop the same visitor answering the
// same draft twice, and nothing that ties their answers on two drafts together.
export const guestVotes = pgTable('guest_votes', {
  id: serial('id').primaryKey(),
  linkId: integer('link_id').notNull().references(() => wordEntryLinks.id, { onDelete: 'cascade' }),
  voter: text('voter').notNull(),
  value: smallint('value').notNull(), // +1 or -1
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('guest_votes_unique').on(t.linkId, t.voter),
])

// A member an admin trusts to speak for a dialect. Their «yes» under a draft
// in that dialect checks it on its own, as an admin's or moderator's does, and
// a form they add in it starts out checked (server/utils/experts.ts). Expertise
// in a region (مصري) covers the cities inside it (قاهري), not the other way round.
export const dialectExperts = pgTable('dialect_experts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  dialectId: integer('dialect_id').notNull().references(() => dialects.id),
  grantedBy: integer('granted_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('dialect_experts_unique').on(t.userId, t.dialectId),
])

// ---------- flags ----------

export const flags = pgTable('flags', {
  id: serial('id').primaryKey(),
  targetType: voteTarget('target_type').notNull(),
  targetId: integer('target_id').notNull(),
  reason: flagReason('reason').notNull(),
  comment: text('comment'),
  userId: integer('user_id').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  resolvedBy: integer('resolved_by').references(() => users.id),
  resolution: flagResolution('resolution'),
}, t => [
  index('flags_target_idx').on(t.targetType, t.targetId),
  index('flags_open_idx').on(t.resolvedAt),
])

export const flagsRelations = relations(flags, ({ one }) => ({
  reporter: one(users, { fields: [flags.userId], references: [users.id] }),
}))

// ---------- proposals: changes that need an admin's approval ----------
// One mechanism for everything gated: today a dialect's description, later new dialects.

export const proposals = pgTable('proposals', {
  id: serial('id').primaryKey(),
  kind: proposalKind('kind').notNull(),
  targetId: integer('target_id'), // the dialect for dialect_description; null for new_dialect
  data: jsonb('data').notNull().$type<Record<string, unknown>>(),
  authorId: integer('author_id').notNull().references(() => users.id),
  status: proposalStatus('status').notNull().default('pending'),
  decidedBy: integer('decided_by').references(() => users.id),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  note: text('note'), // the admin's word to the proposer
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  index('proposals_status_idx').on(t.status),
  index('proposals_target_idx').on(t.kind, t.targetId),
])

export const proposalsRelations = relations(proposals, ({ one }) => ({
  author: one(users, { fields: [proposals.authorId], references: [users.id] }),
  decider: one(users, { fields: [proposals.decidedBy], references: [users.id] }),
}))

// ---------- moderation log: every admin action, on record ----------

export const moderationLog = pgTable('moderation_log', {
  id: serial('id').primaryKey(),
  actorId: integer('actor_id').notNull().references(() => users.id),
  action: text('action').notNull(), // hide, restore, delete, revert, resolve_flag, approve, reject, ban, unban, confirm, grant_expert, revoke_expert
  targetType: text('target_type').notNull(), // word, entry, link, example, user, flag, proposal
  targetId: integer('target_id').notNull(),
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  index('moderation_log_target_idx').on(t.targetType, t.targetId),
])

export const moderationLogRelations = relations(moderationLog, ({ one }) => ({
  actor: one(users, { fields: [moderationLog.actorId], references: [users.id] }),
}))

// ---------- daily puzzles: one word a day, revealed one dialect at a time ----------
// Curated by an admin screen a few weeks ahead so a dud word can be swapped and
// a word never repeats; a fallback picks the most divergent unused word when
// the queue runs dry (server/utils/daily.ts). date is 'YYYY-MM-DD', the
// calendar day the puzzle is live — a plain string rather than a date column,
// since the app always reads and writes it in that one format and a string
// sorts and compares chronologically without a timezone to get wrong.

export const dailyPuzzles = pgTable('daily_puzzles', {
  id: serial('id').primaryKey(),
  date: text('date').notNull().unique(),
  wordId: integer('word_id').notNull().references(() => words.id),
  // Entry ids, most-divergent-from-the-headword first: the reveal order
  // (docs/REACH.md, Phase R3). One entry per dialect group, up to six.
  revealOrder: jsonb('reveal_order').notNull().$type<number[]>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  index('daily_puzzles_word_idx').on(t.wordId),
])

export const dailyPuzzlesRelations = relations(dailyPuzzles, ({ one }) => ({
  word: one(words, { fields: [dailyPuzzles.wordId], references: [words.id] }),
}))

// ---------- dialect quiz: «من أي لهجة؟» — three multiple-choice rounds a day ----------
// One row per (date, slot 1-3): a dialect form to show and the four dialect
// groups offered for it, chosen and fixed at creation so every player that
// day sees the same round and a page reload does not reshuffle the choices.
// The correct answer is a dialect *group*, never a specific sub-dialect —
// neighbouring sub-dialects say too much the same way for that to be a fair
// single answer (the reason /daily guesses the word, not the dialect, in the
// first place; see docs/REACH.md, Phase R3's own note on this).

export const dialectQuizRounds = pgTable('dialect_quiz_rounds', {
  id: serial('id').primaryKey(),
  date: text('date').notNull(),
  slot: smallint('slot').notNull(), // 1, 2 or 3
  entryId: integer('entry_id').notNull().references(() => entries.id),
  wordId: integer('word_id').notNull().references(() => words.id),
  correctGroupId: integer('correct_group_id').notNull().references(() => dialects.id),
  // Four dialect ids, the correct one among them, in the order shown — fixed
  // here rather than reshuffled per request for the same reason revealOrder is.
  choiceGroupIds: jsonb('choice_group_ids').notNull().$type<number[]>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('dialect_quiz_rounds_date_slot_unique').on(t.date, t.slot),
])

export const dialectQuizRoundsRelations = relations(dialectQuizRounds, ({ one }) => ({
  entry: one(entries, { fields: [dialectQuizRounds.entryId], references: [entries.id] }),
  word: one(words, { fields: [dialectQuizRounds.wordId], references: [words.id] }),
  correctGroup: one(dialects, { fields: [dialectQuizRounds.correctGroupId], references: [dialects.id] }),
}))

// ---------- search misses: what people typed and found nothing for ----------
// One row per distinct normalised term, counted up on every miss instead of
// logged per-visit, so this stays small and reads as a ranked list of what to
// seed next (see docs/REACH.md, Phase R1).

export const searchMisses = pgTable('search_misses', {
  id: serial('id').primaryKey(),
  term: text('term').notNull(), // as typed, for display
  termNormalized: text('term_normalized').notNull().unique(),
  count: integer('count').notNull().default(1),
  // How often someone got results but said they were not the word they meant
  // (POST /api/search-misses): a near-spelling or a homograph standing in for
  // a word we do not have. A stronger signal than a plain miss.
  reports: integer('reports').notNull().default(0),
  lastSearchedAt: timestamp('last_searched_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Each miss once more, as it happened: coarse facts about who searched, so the
// list above can tell a person in Cairo from a crawler in a data centre. Never
// the IP address and never an account: the country and network are looked up
// from the IP and the IP is dropped, and `visitor` is a hash that changes every
// day, so it counts distinct people within a day and follows nobody past it.
// Kept for 90 days (server/utils/searchVisitor.ts); the counter above stays.
export const searchMissEvents = pgTable('search_miss_events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  missId: integer('miss_id').notNull().references(() => searchMisses.id, { onDelete: 'cascade' }),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  country: text('country'), // ISO 3166 code, e.g. EG
  asn: integer('asn'),
  network: text('network'), // who owns the IP range: an ISP, or a cloud provider
  visitor: text('visitor'), // daily-rotating hash of IP + browser
  device: text('device'), // mobile | tablet | desktop
  os: text('os'),
  browser: text('browser'),
  lang: text('lang'), // the browser's first language, e.g. ar-EG
  timezone: text('timezone'), // sent by the page's own script, so only from a browser running it
  referrer: text('referrer'), // the site they arrived from, host only
  via: text('via').notNull(), // app: typed into the running page | page: a /?q= URL loaded | api: neither
  signedIn: boolean('signed_in').notNull().default(false),
  bot: text('bot'), // why this looks automated, or null when it looks like a person
  kind: text('kind').notNull().default('miss'), // miss: the search found nothing | report: it found words, and the searcher said none was the one
}, t => [
  index('search_miss_events_miss_idx').on(t.missId, t.at),
  index('search_miss_events_at_idx').on(t.at),
])

// ---------- relations (for db.query.* helpers) ----------

export const dialectsRelations = relations(dialects, ({ one, many }) => ({
  parent: one(dialects, { fields: [dialects.parentId], references: [dialects.id], relationName: 'tree' }),
  children: many(dialects, { relationName: 'tree' }),
  entries: many(entries),
}))

export const usersRelations = relations(users, ({ many }) => ({
  oauthAccounts: many(oauthAccounts),
  expertIn: many(dialectExperts),
}))

export const dialectExpertsRelations = relations(dialectExperts, ({ one }) => ({
  user: one(users, { fields: [dialectExperts.userId], references: [users.id] }),
  dialect: one(dialects, { fields: [dialectExperts.dialectId], references: [dialects.id] }),
}))

export const oauthAccountsRelations = relations(oauthAccounts, ({ one }) => ({
  user: one(users, { fields: [oauthAccounts.userId], references: [users.id] }),
}))

export const searchMissesRelations = relations(searchMisses, ({ many }) => ({
  events: many(searchMissEvents),
}))

export const searchMissEventsRelations = relations(searchMissEvents, ({ one }) => ({
  miss: one(searchMisses, { fields: [searchMissEvents.missId], references: [searchMisses.id] }),
}))

export const wordsRelations = relations(words, ({ one, many }) => ({
  links: many(wordEntryLinks),
  author: one(users, { fields: [words.createdBy], references: [users.id] }),
}))

export const entriesRelations = relations(entries, ({ one, many }) => ({
  dialect: one(dialects, { fields: [entries.dialectId], references: [dialects.id] }),
  links: many(wordEntryLinks),
  examples: many(examples),
  spellings: many(entrySpellings),
  author: one(users, { fields: [entries.createdBy], references: [users.id] }),
}))

export const entrySpellingsRelations = relations(entrySpellings, ({ one }) => ({
  entry: one(entries, { fields: [entrySpellings.entryId], references: [entries.id] }),
}))

export const wordEntryLinksRelations = relations(wordEntryLinks, ({ one }) => ({
  word: one(words, { fields: [wordEntryLinks.wordId], references: [words.id] }),
  entry: one(entries, { fields: [wordEntryLinks.entryId], references: [entries.id] }),
  source: one(sources, { fields: [wordEntryLinks.sourceId], references: [sources.id] }),
}))

export const sourcesRelations = relations(sources, ({ many }) => ({
  links: many(wordEntryLinks),
}))

export const examplesRelations = relations(examples, ({ one }) => ({
  entry: one(entries, { fields: [examples.entryId], references: [entries.id] }),
  author: one(users, { fields: [examples.createdBy], references: [users.id] }),
}))

export const revisionsRelations = relations(revisions, ({ one }) => ({
  author: one(users, { fields: [revisions.authorId], references: [users.id] }),
}))
