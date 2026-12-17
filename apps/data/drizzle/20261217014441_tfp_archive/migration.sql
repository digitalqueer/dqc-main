CREATE SCHEMA "tfp";
--> statement-breakpoint
CREATE TABLE "import_run" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "import_run_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"source" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"finished_at" timestamp,
	"counts" jsonb,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "tfp"."bill" (
	"id" text PRIMARY KEY,
	"case_name" text NOT NULL,
	"level" text NOT NULL,
	"state" text,
	"status" text NOT NULL,
	"impact" text NOT NULL,
	"progress" text NOT NULL,
	"categories" text[] NOT NULL,
	"summary" text,
	"information_url" text NOT NULL,
	"last_activity_on" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tfp"."bill_legislator" (
	"bill_id" text,
	"legislator_id" text,
	"role" text,
	CONSTRAINT "bill_legislator_pkey" PRIMARY KEY("bill_id","legislator_id","role")
);
--> statement-breakpoint
CREATE TABLE "tfp"."legislator" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"party" text NOT NULL,
	"role" text NOT NULL,
	"level" text NOT NULL,
	"state" text NOT NULL,
	"district" text NOT NULL,
	"reelection_on" date,
	"legiscan_id" integer,
	"follow_the_money_id" integer,
	"email" text,
	"website" text,
	"facebook" text,
	"twitter" text,
	"capitol_phone" text,
	"capitol_address" text,
	"district_phone" text,
	"district_address" text
);
--> statement-breakpoint
CREATE TABLE "tfp"."newsletter" (
	"url" text PRIMARY KEY,
	"sent_on" date NOT NULL,
	"headlines" text[]
);
--> statement-breakpoint
CREATE TABLE "tfp"."vote" (
	"bill_id" text,
	"legislator_id" text,
	"vote" text NOT NULL,
	CONSTRAINT "vote_pkey" PRIMARY KEY("bill_id","legislator_id")
);
--> statement-breakpoint
CREATE INDEX "import_run_started_at_idx" ON "import_run" ("started_at");--> statement-breakpoint
CREATE INDEX "tfp_bill_state_idx" ON "tfp"."bill" ("state");--> statement-breakpoint
CREATE INDEX "tfp_bill_last_activity_on_idx" ON "tfp"."bill" ("last_activity_on");--> statement-breakpoint
CREATE INDEX "tfp_bill_categories_idx" ON "tfp"."bill" USING gin ("categories");--> statement-breakpoint
CREATE INDEX "tfp_bill_legislator_legislator_id_idx" ON "tfp"."bill_legislator" ("legislator_id");--> statement-breakpoint
CREATE INDEX "tfp_legislator_state_idx" ON "tfp"."legislator" ("state");--> statement-breakpoint
CREATE INDEX "tfp_legislator_legiscan_id_idx" ON "tfp"."legislator" ("legiscan_id");--> statement-breakpoint
CREATE INDEX "tfp_newsletter_sent_on_idx" ON "tfp"."newsletter" ("sent_on");--> statement-breakpoint
CREATE INDEX "tfp_vote_legislator_id_idx" ON "tfp"."vote" ("legislator_id");--> statement-breakpoint
ALTER TABLE "tfp"."bill_legislator" ADD CONSTRAINT "bill_legislator_bill_id_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "tfp"."bill"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tfp"."bill_legislator" ADD CONSTRAINT "bill_legislator_legislator_id_legislator_id_fkey" FOREIGN KEY ("legislator_id") REFERENCES "tfp"."legislator"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tfp"."vote" ADD CONSTRAINT "vote_bill_id_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "tfp"."bill"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tfp"."vote" ADD CONSTRAINT "vote_legislator_id_legislator_id_fkey" FOREIGN KEY ("legislator_id") REFERENCES "tfp"."legislator"("id") ON DELETE CASCADE;