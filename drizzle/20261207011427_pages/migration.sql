CREATE TABLE "menu_item" (
	"id" uuid PRIMARY KEY,
	"page_id" uuid,
	"url" text,
	"label" text,
	"icon" text DEFAULT 'link' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "menu_item_page_or_url" CHECK (("page_id" is null) <> ("url" is null))
);
--> statement-breakpoint
CREATE TABLE "page" (
	"id" uuid PRIMARY KEY,
	"path" text NOT NULL UNIQUE,
	"title" text NOT NULL,
	"description" text,
	"share_title" text,
	"draft_content" jsonb,
	"draft_updated_at" timestamp,
	"published_content" jsonb,
	"published_at" timestamp,
	"revised_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "menu_item" ADD CONSTRAINT "menu_item_page_id_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE;