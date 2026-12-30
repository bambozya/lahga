-- The three search indexes (#12) were made by hand in 0005 and 0020 and never
-- declared in schema.ts, so drizzle-kit did not know them. Now they are
-- declared; this migration only records them. IF NOT EXISTS: on a database
-- that already has them (every one since 0005 and 0020) it does nothing.
CREATE INDEX IF NOT EXISTS "entries_form_trgm_idx" ON "entries" USING gin ("form_normalized" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "entry_spellings_form_trgm_idx" ON "entry_spellings" USING gin ("form_normalized" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "words_headword_trgm_idx" ON "words" USING gin ("headword_normalized" gin_trgm_ops);