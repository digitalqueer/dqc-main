CREATE TABLE "import_file" (
	"id" uuid PRIMARY KEY,
	"storage_key" text NOT NULL UNIQUE,
	"file_name" text NOT NULL,
	"byte_size" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"headers" text[],
	"row_count" integer,
	"sample" jsonb,
	"uploaded_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_mapping" (
	"destination" text PRIMARY KEY,
	"columns" jsonb NOT NULL,
	"updated_by" text,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "import_run" ADD COLUMN "file_id" uuid;--> statement-breakpoint
ALTER TABLE "import_run" ADD COLUMN "file_name" text;--> statement-breakpoint
ALTER TABLE "import_run" ADD COLUMN "started_by" text;--> statement-breakpoint
CREATE INDEX "import_file_status_created_at_idx" ON "import_file" ("status","created_at");--> statement-breakpoint
ALTER TABLE "import_file" ADD CONSTRAINT "import_file_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "import_mapping" ADD CONSTRAINT "import_mapping_updated_by_user_id_fkey" FOREIGN KEY ("updated_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "import_run" ADD CONSTRAINT "import_run_file_id_import_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "import_file"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "import_run" ADD CONSTRAINT "import_run_started_by_user_id_fkey" FOREIGN KEY ("started_by") REFERENCES "user"("id") ON DELETE SET NULL;