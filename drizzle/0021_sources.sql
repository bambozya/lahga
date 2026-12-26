CREATE TYPE "public"."source_kind" AS ENUM('dictionary', 'wiki', 'model', 'contributor', 'unknown');--> statement-breakpoint
CREATE TABLE "sources" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"kind" "source_kind" NOT NULL,
	"name" text NOT NULL,
	"url" text,
	"licence" text,
	"model" text,
	"drafted_on" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sources_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "word_entry_links" ADD COLUMN "source_id" integer;--> statement-breakpoint
ALTER TABLE "word_entry_links" ADD CONSTRAINT "word_entry_links_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "word_entry_links_source_idx" ON "word_entry_links" USING btree ("source_id");--> statement-breakpoint
-- The row every link made on the site points at (CONTRIBUTOR_SOURCE in
-- shared/utils/sources.ts); created_by on the link names the account.
INSERT INTO "sources" ("slug", "kind", "name") VALUES ('contributors', 'contributor', 'مساهمو لهجة') ON CONFLICT ("slug") DO NOTHING;
