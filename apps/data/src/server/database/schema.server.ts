// The data platform's tables. drizzle-kit reads this file to generate the
// migrations in ./drizzle.
import { user } from "@dqc/auth/schema";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgSchema,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { type ColumnMapping, IMPORT_FILE_STATUSES } from "../../lib/imports";
import { JOB_RUN_STATUSES, JOB_TRIGGERS } from "../../lib/jobs";
import { US_STATE_CODES } from "../../lib/states";
import {
  TFP_BILL_CATEGORIES,
  TFP_BILL_IMPACTS,
  TFP_BILL_LEGISLATOR_ROLES,
  TFP_BILL_PROGRESS,
  TFP_BILL_STATUSES,
  TFP_LEVELS,
  TFP_PARTIES,
  TFP_ROLES,
  TFP_VOTES,
} from "../../lib/tfp";

// <-- Authentication -->
// Better Auth's tables, from @dqc/auth. Exported here so drizzle-kit's
// migrations create them in this database.
export { account, session, user, verification } from "@dqc/auth/schema";

// <-- API keys -->
/**
 * Keys for the API (/api/v1), made on the API keys page. Better Auth's API
 * key plugin reads and writes this table by its field names (see
 * server/api-keys.server.ts). Only a hash of each key is kept: the
 * key itself is shown once, when it's made.
 */
export const apiKey = pgTable(
  "api_key",
  {
    id: text("id").primaryKey(),
    /** The plugin's configuration it was made with; there's one, "default". */
    configId: text("config_id").default("default").notNull(),
    /** What it's for, e.g. "dqc.dev". */
    name: text("name"),
    /** The key's first characters, to tell keys apart. */
    start: text("start"),
    /** The user who made it. */
    referenceId: text("reference_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    prefix: text("prefix"),
    /** A hash of the key. */
    key: text("key").notNull(),
    refillInterval: integer("refill_interval"),
    refillAmount: integer("refill_amount"),
    lastRefillAt: timestamp("last_refill_at"),
    enabled: boolean("enabled").default(true).notNull(),
    /** Requests allowed per window (see api-keys.server.ts). */
    rateLimitEnabled: boolean("rate_limit_enabled").default(true).notNull(),
    rateLimitTimeWindow: integer("rate_limit_time_window"),
    rateLimitMax: integer("rate_limit_max"),
    requestCount: integer("request_count").default(0).notNull(),
    remaining: integer("remaining"),
    /** When it was last used. */
    lastRequest: timestamp("last_request"),
    expiresAt: timestamp("expires_at"),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
    permissions: text("permissions"),
    metadata: text("metadata"),
  },
  (table) => [
    index("api_key_key_idx").on(table.key),
    index("api_key_reference_id_idx").on(table.referenceId),
    index("api_key_config_id_idx").on(table.configId),
  ],
);

// <-- Imports (see server/imports) -->
/**
 * A CSV file uploaded on the Imports page, kept in the resources bucket at
 * `storageKey` until it's deleted there. "pending" from the upload's start
 * until the file is checked; only "ready" files are listed.
 */
export const importFile = pgTable(
  "import_file",
  {
    id: uuid("id").primaryKey(),
    storageKey: text("storage_key").notNull().unique(),
    /** The name it was uploaded with, e.g. "bills.csv". */
    fileName: text("file_name").notNull(),
    byteSize: integer("byte_size").notNull(),
    status: text("status", { enum: IMPORT_FILE_STATUSES })
      .default("pending")
      .notNull(),
    /** Its columns' names, from its header row, once it's checked. */
    headers: text("headers").array(),
    /** How many rows it has after the header row. */
    rowCount: integer("row_count"),
    /** A few of each column's values, to show while mapping, by header. */
    sample: jsonb("sample").$type<Record<string, string[]>>(),
    uploadedBy: text("uploaded_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("import_file_status_created_at_idx").on(
      table.status,
      table.createdAt,
    ),
  ],
);
export type ImportFile = typeof importFile.$inferSelect;
export type NewImportFile = typeof importFile.$inferInsert;

/** The column mapping last used for each destination, to start the next from. */
export const importMapping = pgTable("import_mapping", {
  /** The destination's name, e.g. "tfp-bills". */
  destination: text("destination").primaryKey(),
  columns: jsonb("columns").$type<ColumnMapping>().notNull(),
  updatedBy: text("updated_by").references(() => user.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const IMPORT_STATUSES = ["running", "succeeded", "failed"] as const;

/** How many records an import added, changed, removed or left as they were. */
export interface ImportCounts {
  added: number;
  changed: number;
  removed: number;
  unchanged: number;
}

/** One run of an import: a file into a destination. */
export const importRun = pgTable(
  "import_run",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    /**
     * Where it imported to: a destination's name, e.g. "tfp-bills", or
     * "tfp-archive" for the JSON import that came before them.
     */
    source: text("source").notNull(),
    /** The file it read, while it's kept; file_name keeps its name. */
    fileId: uuid("file_id").references(() => importFile.id, {
      onDelete: "set null",
    }),
    fileName: text("file_name"),
    /** Who ran it, on the Imports page. */
    startedBy: text("started_by").references(() => user.id, {
      onDelete: "set null",
    }),
    status: text("status", { enum: IMPORT_STATUSES })
      .default("running")
      .notNull(),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    finishedAt: timestamp("finished_at"),
    /** Counts per kind of record, e.g. [{ records: "bills", added: 3, ... }]. */
    counts: jsonb("counts").$type<({ records: string } & ImportCounts)[]>(),
    /** Why it failed. */
    error: text("error"),
  },
  (table) => [index("import_run_started_at_idx").on(table.startedAt)],
);
export type ImportRun = typeof importRun.$inferSelect;

// <-- Scheduled jobs (see lib/jobs.ts and server/jobs) -->
/** One run of a job. */
export const jobRun = pgTable(
  "job_run",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    /** Which job, e.g. "clean-up". */
    job: text("job").notNull(),
    trigger: text("trigger", { enum: JOB_TRIGGERS }).notNull(),
    /** Who ran it from the Jobs page. */
    startedBy: text("started_by").references(() => user.id, {
      onDelete: "set null",
    }),
    status: text("status", { enum: JOB_RUN_STATUSES })
      .default("running")
      .notNull(),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    finishedAt: timestamp("finished_at"),
    /** What it did, in a sentence, e.g. "Deleted 3 expired sessions…". */
    summary: text("summary"),
    /** Why it failed or stopped. */
    error: text("error"),
  },
  (table) => [
    index("job_run_job_started_at_idx").on(table.job, table.startedAt),
  ],
);
export type JobRun = typeof jobRun.$inferSelect;

// <-- The Trans Formations Project's archive (see lib/tfp.ts) -->
// Imported from CSV files of TFP's export (server/imports/tfp-destinations.server.ts),
// and never edited here. Records keep their Airtable ids, e.g. "recEjP5asJ4Een84W".
export const tfp = pgSchema("tfp");

export const tfpBill = tfp.table(
  "bill",
  {
    id: text("id").primaryKey(),
    /** The state's postal code and the bill's number, e.g. "MA H551". */
    caseName: text("case_name").notNull(),
    level: text("level", { enum: TFP_LEVELS }).notNull(),
    /** Null for national bills. */
    state: text("state", { enum: US_STATE_CODES }),
    status: text("status", { enum: TFP_BILL_STATUSES }).notNull(),
    impact: text("impact", { enum: TFP_BILL_IMPACTS }).notNull(),
    progress: text("progress", { enum: TFP_BILL_PROGRESS }).notNull(),
    categories: text("categories", { enum: TFP_BILL_CATEGORIES })
      .array()
      .notNull(),
    summary: text("summary"),
    /** The bill's page, usually on LegiScan. */
    informationUrl: text("information_url").notNull(),
    lastActivityOn: date("last_activity_on").notNull(),
  },
  (table) => [
    index("tfp_bill_state_idx").on(table.state),
    index("tfp_bill_last_activity_on_idx").on(table.lastActivityOn),
    index("tfp_bill_categories_idx").using("gin", table.categories),
  ],
);
export type TfpBill = typeof tfpBill.$inferSelect;
export type NewTfpBill = typeof tfpBill.$inferInsert;

/** A seat in a state legislature or Congress, and who held it. */
export const tfpLegislator = tfp.table(
  "legislator",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    party: text("party", { enum: TFP_PARTIES }).notNull(),
    role: text("role", { enum: TFP_ROLES }).notNull(),
    level: text("level", { enum: TFP_LEVELS }).notNull(),
    /** The state they represent, in Congress too. */
    state: text("state", { enum: US_STATE_CODES }).notNull(),
    district: text("district").notNull(),
    reelectionOn: date("reelection_on"),
    /** Their ids at LegiScan and at FollowTheMoney.org. */
    legiscanId: integer("legiscan_id"),
    followTheMoneyId: integer("follow_the_money_id"),
    email: text("email"),
    website: text("website"),
    facebook: text("facebook"),
    twitter: text("twitter"),
    capitolPhone: text("capitol_phone"),
    capitolAddress: text("capitol_address"),
    districtPhone: text("district_phone"),
    districtAddress: text("district_address"),
  },
  (table) => [
    index("tfp_legislator_state_idx").on(table.state),
    index("tfp_legislator_legiscan_id_idx").on(table.legiscanId),
  ],
);
export type TfpLegislator = typeof tfpLegislator.$inferSelect;
export type NewTfpLegislator = typeof tfpLegislator.$inferInsert;

/** Who sponsored a bill, and who TFP asked people to contact about it. */
export const tfpBillLegislator = tfp.table(
  "bill_legislator",
  {
    billId: text("bill_id")
      .notNull()
      .references(() => tfpBill.id, { onDelete: "cascade" }),
    legislatorId: text("legislator_id")
      .notNull()
      .references(() => tfpLegislator.id, { onDelete: "cascade" }),
    role: text("role", { enum: TFP_BILL_LEGISLATOR_ROLES }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.billId, table.legislatorId, table.role] }),
    index("tfp_bill_legislator_legislator_id_idx").on(table.legislatorId),
  ],
);

/** How each legislator voted on a bill, where TFP recorded it. */
export const tfpVote = tfp.table(
  "vote",
  {
    billId: text("bill_id")
      .notNull()
      .references(() => tfpBill.id, { onDelete: "cascade" }),
    legislatorId: text("legislator_id")
      .notNull()
      .references(() => tfpLegislator.id, { onDelete: "cascade" }),
    vote: text("vote", { enum: TFP_VOTES }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.billId, table.legislatorId] }),
    index("tfp_vote_legislator_id_idx").on(table.legislatorId),
  ],
);

/** TFP's newsletters, as archived by Mailchimp. */
export const tfpNewsletter = tfp.table(
  "newsletter",
  {
    /** The archived copy, without any subscriber id. */
    url: text("url").primaryKey(),
    sentOn: date("sent_on").notNull(),
    /** Its headlines, where the archive lists them. */
    headlines: text("headlines").array(),
  },
  (table) => [index("tfp_newsletter_sent_on_idx").on(table.sentOn)],
);
export type TfpNewsletter = typeof tfpNewsletter.$inferSelect;

// <-- The newsletter archive (see server/newsletters) -->
/**
 * A copy of one of TFP's newsletters, as Mailchimp archived it, cleaned and
 * kept in the resources bucket at `storageKey`. Anyone can read it at
 * /tfp/newsletters/{slug}. Uploading the page again replaces it (they're
 * matched by Mailchimp's campaign id) and keeps what was changed here.
 */
export const tfpNewsletterCopy = tfp.table(
  "newsletter_copy",
  {
    id: uuid("id").primaryKey(),
    /** The end of its address, e.g. "2025-09-19". */
    slug: text("slug").notNull().unique(),
    /** Mailchimp's id for the campaign, from the page, e.g. "932e9173be". */
    campaignId: text("campaign_id").notNull().unique(),
    /** The newsletter record it's a copy of, if any. */
    newsletterUrl: text("newsletter_url")
      .unique()
      .references(() => tfpNewsletter.url, {
        onDelete: "set null",
        onUpdate: "cascade",
      }),
    title: text("title").notNull(),
    sentOn: date("sent_on").notNull(),
    /** Its own link on Mailchimp, e.g. https://mailchi.mp/…, from the page. */
    mailchimpUrl: text("mailchimp_url"),
    /** The name of the file it came from, e.g. "2025-09-19.html". */
    fileName: text("file_name").notNull(),
    /** The cleaned page in the bucket. Each version gets a new key. */
    storageKey: text("storage_key").notNull().unique(),
    /** Of the cleaned page, to tell an upload that changes nothing. */
    sha256: text("sha256").notNull(),
    byteSize: integer("byte_size").notNull(),
    /** Images the page pointed to that weren't uploaded with it. */
    missingImages: text("missing_images").array().notNull().default([]),
    uploadedBy: text("uploaded_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [index("tfp_newsletter_copy_sent_on_idx").on(table.sentOn)],
);
export type TfpNewsletterCopy = typeof tfpNewsletterCopy.$inferSelect;
export type NewTfpNewsletterCopy = typeof tfpNewsletterCopy.$inferInsert;

/**
 * An image the archived newsletters show, kept in the bucket at `storageKey`
 * and stored once however many use it: its id comes from its contents.
 */
export const tfpNewsletterAsset = tfp.table("newsletter_asset", {
  /** The first 32 hex digits of its SHA-256. */
  id: text("id").primaryKey(),
  contentType: text("content_type").notNull(),
  byteSize: integer("byte_size").notNull(),
  storageKey: text("storage_key").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export type TfpNewsletterAsset = typeof tfpNewsletterAsset.$inferSelect;

/**
 * Which images each copy shows. An image a copy shows can't be deleted, so
 * removing unused images can't race an upload that's using one.
 */
export const tfpNewsletterCopyAsset = tfp.table(
  "newsletter_copy_asset",
  {
    copyId: uuid("copy_id")
      .notNull()
      .references(() => tfpNewsletterCopy.id, { onDelete: "cascade" }),
    assetId: text("asset_id")
      .notNull()
      .references(() => tfpNewsletterAsset.id),
  },
  (table) => [
    primaryKey({ columns: [table.copyId, table.assetId] }),
    index("tfp_newsletter_copy_asset_asset_id_idx").on(table.assetId),
  ],
);
