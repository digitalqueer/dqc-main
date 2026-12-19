ALTER TABLE "session" ADD COLUMN "impersonated_by" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "role" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banned" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "ban_reason" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "ban_expires" timestamp;--> statement-breakpoint
-- Roles for the people already here. Everyone so far signed in with DQC, and
-- was an admin, so they stay admins; anyone without a DQC account is a user.
UPDATE "user" SET "role" = CASE
  WHEN EXISTS (
    SELECT 1 FROM "account"
    WHERE "account"."user_id" = "user"."id" AND "account"."provider_id" = 'dqc'
  ) THEN 'admin'
  ELSE 'user'
END
WHERE "role" IS NULL;
