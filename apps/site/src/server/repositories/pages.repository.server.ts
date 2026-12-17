import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import type { PageContent } from "../../lib/pages";
import type { AppDatabase } from "../database/index.server";
import { page } from "../database/schema.server";

type PageDetails = {
  title: string;
  description: string | null;
  shareTitle: string | null;
  /** Moves the page; leave it out to keep its path. */
  path?: string;
};

const PAGE_SUMMARY = {
  id: page.id,
  path: page.path,
  title: page.title,
  description: page.description,
  shareTitle: page.shareTitle,
};

/**
 * Draft/publish state, worked out in the database so lists never load
 * content. jsonb equality ignores key order, so an unchanged draft compares
 * equal to what's published.
 */
const PUBLISH_STATUS = {
  draftUpdatedAt: page.draftUpdatedAt,
  publishedAt: page.publishedAt,
  isPublished: sql<boolean>`${page.publishedContent} is not null`,
  hasUnpublishedChanges: sql<boolean>`(${page.draftContent} is not null and ${page.draftContent} is distinct from ${page.publishedContent})`,
};

/** Returned by writes: enough to name the page in a toast. */
const PAGE_REFERENCE = { id: page.id, path: page.path, name: page.title };

export class PagesRepository {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  /** Every page, by path, with its publish state (not its content). */
  public listPages() {
    return this.db
      .select({ ...PAGE_SUMMARY, ...PUBLISH_STATUS, updatedAt: page.updatedAt })
      .from(page)
      .orderBy(asc(page.path));
  }

  /** The id of the page at `path`, or null when there's none. */
  public async findPageIdByPath(path: string) {
    const rows = await this.db
      .select({ id: page.id })
      .from(page)
      .where(eq(page.path, path))
      .limit(1);
    return rows[0]?.id ?? null;
  }

  /** The ids of every page, to check references to them (the menu's). */
  public async listPageIds() {
    const rows = await this.db.select({ id: page.id }).from(page);
    return rows.map(({ id }) => id);
  }

  /** The page at `path` with its published content (never the draft). */
  public async getPublishedPage(path: string) {
    const rows = await this.db
      .select({ ...PAGE_SUMMARY, content: page.publishedContent })
      .from(page)
      .where(and(eq(page.path, path), isNotNull(page.publishedContent)))
      .limit(1);
    return rows[0] ?? null;
  }

  /** A page's details, both versions of its content, and their dates (for the editor). */
  public async getPage(id: string) {
    const rows = await this.db
      .select({
        ...PAGE_SUMMARY,
        draftContent: page.draftContent,
        draftUpdatedAt: page.draftUpdatedAt,
        publishedContent: page.publishedContent,
        publishedAt: page.publishedAt,
      })
      .from(page)
      .where(eq(page.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  /** A new page with no blocks, unpublished. */
  public async createPage(details: { path: string; title: string }) {
    const rows = await this.db
      .insert(page)
      .values(details)
      .returning(PAGE_REFERENCE);
    return rows[0];
  }

  /** Deletes the page; its menu items go with it (see menu_item). */
  public async deletePage(id: string) {
    const rows = await this.db
      .delete(page)
      .where(eq(page.id, id))
      .returning(PAGE_REFERENCE);
    return rows[0] ?? null;
  }

  public async updatePageDetails(id: string, details: PageDetails) {
    const rows = await this.db
      .update(page)
      .set(details)
      .where(eq(page.id, id))
      .returning(PAGE_REFERENCE);
    return rows[0] ?? null;
  }

  /** Saves the draft. The published page is unchanged. */
  public async savePageDraft(id: string, content: PageContent) {
    const rows = await this.db
      .update(page)
      .set({ draftContent: content, draftUpdatedAt: new Date() })
      .where(eq(page.id, id))
      .returning(PUBLISH_STATUS);
    return rows[0] ?? null;
  }

  /**
   * Saves `content` as the draft and publishes it. Going live sets
   * `publishedAt`; publishing changes to a live page keeps that date and
   * sets `revisedAt` instead.
   */
  public async publishPage(id: string, content: PageContent) {
    const [current] = await this.db
      .select({ publishedAt: page.publishedAt })
      .from(page)
      .where(eq(page.id, id))
      .limit(1);
    if (!current) return null;

    const now = new Date();
    const is_going_live = current.publishedAt === null;
    const rows = await this.db
      .update(page)
      .set({
        draftContent: content,
        draftUpdatedAt: now,
        publishedContent: content,
        // `undefined` leaves the column as it is.
        publishedAt: is_going_live ? now : undefined,
        revisedAt: is_going_live ? null : now,
      })
      .where(eq(page.id, id))
      .returning(PUBLISH_STATUS);
    return rows[0] ?? null;
  }

  /** Takes the page off the site. The draft is kept. */
  public async unpublishPage(id: string) {
    const rows = await this.db
      .update(page)
      .set({ publishedContent: null, publishedAt: null, revisedAt: null })
      .where(eq(page.id, id))
      .returning(PUBLISH_STATUS);
    return rows[0] ?? null;
  }
}
