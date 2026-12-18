CREATE TABLE "tfp"."newsletter_asset" (
	"id" text PRIMARY KEY,
	"content_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"storage_key" text NOT NULL UNIQUE,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tfp"."newsletter_copy" (
	"id" uuid PRIMARY KEY,
	"slug" text NOT NULL UNIQUE,
	"campaign_id" text NOT NULL UNIQUE,
	"newsletter_url" text UNIQUE,
	"title" text NOT NULL,
	"sent_on" date NOT NULL,
	"mailchimp_url" text,
	"file_name" text NOT NULL,
	"storage_key" text NOT NULL UNIQUE,
	"sha256" text NOT NULL,
	"byte_size" integer NOT NULL,
	"missing_images" text[] DEFAULT '{}'::text[] NOT NULL,
	"uploaded_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tfp"."newsletter_copy_asset" (
	"copy_id" uuid,
	"asset_id" text,
	CONSTRAINT "newsletter_copy_asset_pkey" PRIMARY KEY("copy_id","asset_id")
);
--> statement-breakpoint
CREATE INDEX "tfp_newsletter_copy_sent_on_idx" ON "tfp"."newsletter_copy" ("sent_on");--> statement-breakpoint
CREATE INDEX "tfp_newsletter_copy_asset_asset_id_idx" ON "tfp"."newsletter_copy_asset" ("asset_id");--> statement-breakpoint
ALTER TABLE "tfp"."newsletter_copy" ADD CONSTRAINT "newsletter_copy_newsletter_url_newsletter_url_fkey" FOREIGN KEY ("newsletter_url") REFERENCES "tfp"."newsletter"("url") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "tfp"."newsletter_copy" ADD CONSTRAINT "newsletter_copy_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "tfp"."newsletter_copy_asset" ADD CONSTRAINT "newsletter_copy_asset_copy_id_newsletter_copy_id_fkey" FOREIGN KEY ("copy_id") REFERENCES "tfp"."newsletter_copy"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tfp"."newsletter_copy_asset" ADD CONSTRAINT "newsletter_copy_asset_asset_id_newsletter_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "tfp"."newsletter_asset"("id");