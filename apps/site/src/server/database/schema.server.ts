import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { v7 as uuidv7 } from "uuid";
import { MEDIA_STATUSES } from "../../lib/media";
import type { PageBlock, PageContent } from "../../lib/pages";
import { POST_KINDS } from "../../lib/posts";
import type { RichTextDocument } from "../../lib/rich-text";

// <-- Authentication -->
// Better Auth's tables, from @dqc/auth. Exported here so drizzle-kit's
// migrations create them in this database.
export { account, session, user, verification } from "@dqc/auth/schema";

// <-- Contact requests -->
/** Messages sent from the public contact form, after the Turnstile check. */
export const contactRequest = pgTable(
  "contact_requests",
  {
    id: uuid()
      .primaryKey()
      .$default(() => uuidv7()),
    firstName: varchar("first_name", { length: 255 }).notNull(),
    lastName: varchar("last_name", { length: 255 }).notNull(),
    email: varchar("email_address", { length: 255 }).notNull(),
    comment: text("comment").notNull(),
    /** They asked to join the site's newsletters and future communications. */
    communicationsConsent: boolean("communications_consent").default(false),
    /**
     * Their Resend contact, made when they opted in. Null with consent means
     * adding them to Resend failed (see the server log), so it's still to do.
     */
    communicationsId: char("communications_id", { length: 36 }),
    /** When it was marked read in the admin; null while it's new. */
    readAt: timestamp("read_at"),
    createdAt: timestamp("created_at").notNull().default(sql`now()`),
  },
  (table) => [
    index("contact_request_read_at_created_at_idx").on(
      table.readAt,
      table.createdAt,
    ),
  ],
);
export type ContactRequest = typeof contactRequest.$inferSelect;
export type NewContactRequest = typeof contactRequest.$inferInsert;

// <-- Writing -->
/**
 * Thoughts (/thoughts) and statements (/statements), written in the admin
 * editor. The draft is saved separately from what's published, so content
 * edits stay private until "Publish". The details (title, slug, author,
 * summary) are live as soon as they're saved.
 */
export const post = pgTable(
  "post",
  {
    id: uuid("id")
      .primaryKey()
      .$default(() => uuidv7()),
    kind: text("kind", { enum: POST_KINDS }).notNull(),
    /** URL slug, unique within its kind: /thoughts/{slug} or /statements/{slug}. */
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    /** Free text, e.g. "Devin Sharpe", or "Devin Sharpe and Laith Stevenson". */
    author: text("author"),
    /** Optional hand-written summary for lists and link previews. */
    description: text("description"),
    draftContent: jsonb("draft_content").$type<RichTextDocument>(),
    draftUpdatedAt: timestamp("draft_updated_at"),
    publishedContent: jsonb("published_content").$type<RichTextDocument>(),
    /** Opening text of the published content; the summary when there's no description. */
    excerpt: text("excerpt"),
    /** When the post went live. Set and cleared together with `publishedContent`. */
    publishedAt: timestamp("published_at"),
    /** When changes were last published to an already-live post. */
    revisedAt: timestamp("revised_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    unique("post_kind_slug_unique").on(table.kind, table.slug),
    index("post_kind_published_at_idx").on(table.kind, table.publishedAt),
  ],
);
export type Post = typeof post.$inferSelect;
export type NewPost = typeof post.$inferInsert;

// <-- Projects -->
export const project = pgTable("project", {
  /** URL slug: /projects/{id}. */
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  /** The project's own site, or the organization it was for. */
  websiteLink: text("website_link"),
  sourceLink: text("source_link"),
  /** Free-form display dates, e.g. "Spring 2026". */
  startDate: text("start_date").notNull(),
  endDate: text("end_date"),
  /** Active and past projects are listed (and ordered) separately. */
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});
export type Project = typeof project.$inferSelect;
export type NewProject = typeof project.$inferInsert;

/**
 * A project's page (/projects/{id}), written in the admin editor: a write-up
 * (`*_content`), then blocks, as on the site's pages (`*_blocks`). As with
 * posts, the draft is saved separately and goes live on "Publish"; the
 * write-up and the blocks are saved and published together. A page saved
 * before it had blocks has null for them, which reads as none.
 */
export const projectPage = pgTable("project_page", {
  projectId: text("project_id")
    .primaryKey()
    .references(() => project.id, { onDelete: "cascade", onUpdate: "cascade" }),
  draftContent: jsonb("draft_content").$type<RichTextDocument>(),
  draftBlocks: jsonb("draft_blocks").$type<PageBlock[]>(),
  draftUpdatedAt: timestamp("draft_updated_at"),
  publishedContent: jsonb("published_content").$type<RichTextDocument>(),
  publishedBlocks: jsonb("published_blocks").$type<PageBlock[]>(),
  publishedAt: timestamp("published_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});
export type ProjectPage = typeof projectPage.$inferSelect;

// <-- Team -->
/**
 * The people under "Our Team" on /about, in `sort_order`. Someone is listed
 * once their bio is published; name and pronouns are live as soon as they're
 * saved.
 */
export const teamMember = pgTable("team_member", {
  id: uuid("id")
    .primaryKey()
    .$default(() => uuidv7()),
  name: text("name").notNull(),
  pronouns: text("pronouns"),
  draftContent: jsonb("draft_content").$type<RichTextDocument>(),
  draftUpdatedAt: timestamp("draft_updated_at"),
  publishedContent: jsonb("published_content").$type<RichTextDocument>(),
  publishedAt: timestamp("published_at"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});
export type TeamMember = typeof teamMember.$inferSelect;

// <-- Pages -->
/**
 * Top-level pages built from blocks in the admin. / and /about have routes of
 * their own; every other page is served at /{slug}. As with posts, the draft is saved separately and goes
 * live on "Publish"; the title and description are live as soon as they're
 * saved.
 */
export const page = pgTable("page", {
  id: uuid("id")
    .primaryKey()
    .$default(() => uuidv7()),
  /** Where it's served, e.g. "/about". */
  path: text("path").notNull().unique(),
  /** The page's name: the browser title, its crumb, and its share card. */
  title: text("title").notNull(),
  /** For search results and link previews; the site's own when null. */
  description: text("description"),
  /** The big text on the page's share card; its crumb (or title) when null. */
  shareTitle: text("share_title"),
  draftContent: jsonb("draft_content").$type<PageContent>(),
  draftUpdatedAt: timestamp("draft_updated_at"),
  publishedContent: jsonb("published_content").$type<PageContent>(),
  /** When the page first went live. */
  publishedAt: timestamp("published_at"),
  /** When changes were last published to the live page. */
  revisedAt: timestamp("revised_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});
export type Page = typeof page.$inferSelect;

/**
 * The header's menu, in `sort_order`. An item links to a page (shown once
 * it's published, at its current path, with its title unless `label` is
 * set) or to `url` (a section such as /thoughts, or another site), never
 * both. Deleting a page takes it out of the menu.
 */
export const menuItem = pgTable(
  "menu_item",
  {
    id: uuid("id")
      .primaryKey()
      .$default(() => uuidv7()),
    pageId: uuid("page_id").references(() => page.id, {
      onDelete: "cascade",
    }),
    url: text("url"),
    label: text("label"),
    /** One of LINK_ICONS (lib/pages.ts). */
    icon: text("icon").notNull().default("link"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    check(
      "menu_item_page_or_url",
      sql`(${table.pageId} is null) <> (${table.url} is null)`,
    ),
  ],
);
export type MenuItem = typeof menuItem.$inferSelect;

// <-- Media -->
// Images uploaded to the media library. The files are in the S3 bucket;
// rich-text documents refer to them by id (see lib/rich-text.ts).
export const media = pgTable(
  "media",
  {
    // The upload sets it, so the object key (media/{id}.jpg) can use it.
    id: uuid("id")
      .primaryKey()
      .$default(() => uuidv7()),
    /** Object key in the bucket, e.g. "media/{id}.jpg". */
    storageKey: text("storage_key").notNull().unique(),
    status: text("status", { enum: MEDIA_STATUSES })
      .notNull()
      .default("pending"),
    /** The uploaded file's name, for display only. */
    originalName: text("original_name").notNull(),
    contentType: text("content_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    /** As displayed (after EXIF rotation); null when the browser couldn't decode it. */
    width: integer("width"),
    height: integer("height"),
    altText: text("alt_text"),
    caption: text("caption"),
    /** Lowercase, without "#" (see tagList). */
    tags: text("tags").array().notNull().default([]),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("media_status_created_at_idx").on(table.status, table.createdAt),
    // Serves the library's tag filter (`tags @> '{tag}'`).
    index("media_tags_idx").using("gin", table.tags),
  ],
);
export type Media = typeof media.$inferSelect;
export type NewMedia = typeof media.$inferInsert;
