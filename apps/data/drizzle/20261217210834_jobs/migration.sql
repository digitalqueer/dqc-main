CREATE TABLE "job_run" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "job_run_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"job" text NOT NULL,
	"trigger" text NOT NULL,
	"started_by" text,
	"status" text DEFAULT 'running' NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"finished_at" timestamp,
	"summary" text,
	"error" text
);
--> statement-breakpoint
CREATE INDEX "job_run_job_started_at_idx" ON "job_run" ("job","started_at");--> statement-breakpoint
ALTER TABLE "job_run" ADD CONSTRAINT "job_run_started_by_user_id_fkey" FOREIGN KEY ("started_by") REFERENCES "user"("id") ON DELETE SET NULL;