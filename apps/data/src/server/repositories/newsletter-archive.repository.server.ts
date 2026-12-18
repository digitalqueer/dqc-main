import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  inArray,
  isNull,
  like,
  lt,
  max,
  notExists,
  or,
  sql,
  sum,
} from "drizzle-orm";
import {
  findDatabaseError,
  PG_UNIQUE_VIOLATION,
} from "../database/errors.server";
import type { AppDatabase } from "../database/index.server";
import {
  type NewTfpNewsletterCopy,
  type TfpNewsletterAsset,
  tfpNewsletter,
  tfpNewsletterAsset,
  tfpNewsletterCopy,
  tfpNewsletterCopyAsset,
  user,
} from "../database/schema.server";

/** What a new version of a copy's page changes. */
export type NewsletterPageVersion = Pick<
  NewTfpNewsletterCopy,
  | "fileName"
  | "storageKey"
  | "sha256"
  | "byteSize"
  | "missingImages"
  | "mailchimpUrl"
  | "uploadedBy"
>;

/** What can be changed about a copy on its page. */
export interface NewsletterCopyDetails {
  title: string;
  sentOn: string;
  slug: string;
  newsletterUrl: string | null;
}

/** An image nothing uses anymore, deleted from the table. */
export type DeletedAsset = Pick<TfpNewsletterAsset, "id" | "storageKey">;

/** How many images a copy shows, as a subquery's column. */
const imageCount = () =>
  sql<number>`(select count(*)::int from ${tfpNewsletterCopyAsset} where ${tfpNewsletterCopyAsset.copyId} = ${tfpNewsletterCopy.id})`;

/**
 * The newsletter archive: copies of TFP's newsletters (their pages are in the
 * bucket), the images they show, and which newsletter record each copies.
 */
export class NewsletterArchiveRepository {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  // <-- Copies -->

  /** Every copy, newest first, with the record it's linked to. */
  public listCopies() {
    return this.db
      .select({
        id: tfpNewsletterCopy.id,
        slug: tfpNewsletterCopy.slug,
        title: tfpNewsletterCopy.title,
        sentOn: tfpNewsletterCopy.sentOn,
        byteSize: tfpNewsletterCopy.byteSize,
        missingImages: tfpNewsletterCopy.missingImages,
        newsletterUrl: tfpNewsletterCopy.newsletterUrl,
        recordSentOn: tfpNewsletter.sentOn,
        imageCount: imageCount(),
        updatedAt: tfpNewsletterCopy.updatedAt,
      })
      .from(tfpNewsletterCopy)
      .leftJoin(
        tfpNewsletter,
        eq(tfpNewsletter.url, tfpNewsletterCopy.newsletterUrl),
      )
      .orderBy(desc(tfpNewsletterCopy.sentOn), asc(tfpNewsletterCopy.slug));
  }

  /** A copy, with who last uploaded it and its record, or null. */
  public async getCopy(id: string) {
    const rows = await this.db
      .select({
        ...getTableColumns(tfpNewsletterCopy),
        uploadedByName: user.name,
        recordSentOn: tfpNewsletter.sentOn,
        recordHeadlines: tfpNewsletter.headlines,
        imageCount: imageCount(),
      })
      .from(tfpNewsletterCopy)
      .leftJoin(user, eq(user.id, tfpNewsletterCopy.uploadedBy))
      .leftJoin(
        tfpNewsletter,
        eq(tfpNewsletter.url, tfpNewsletterCopy.newsletterUrl),
      )
      .where(eq(tfpNewsletterCopy.id, id));
    return rows[0] ?? null;
  }

  /** The copy at an address, for its public page, or null. */
  public async findCopyBySlug(slug: string) {
    const rows = await this.db
      .select({
        slug: tfpNewsletterCopy.slug,
        title: tfpNewsletterCopy.title,
        sentOn: tfpNewsletterCopy.sentOn,
        storageKey: tfpNewsletterCopy.storageKey,
      })
      .from(tfpNewsletterCopy)
      .where(eq(tfpNewsletterCopy.slug, slug));
    return rows[0] ?? null;
  }

  /** The copy of a campaign, which an upload of its page replaces, or null. */
  public async findCopyByCampaign(campaign_id: string) {
    const rows = await this.db
      .select({
        ...getTableColumns(tfpNewsletterCopy),
        assetIds: sql<
          string[]
        >`coalesce((select array_agg(${tfpNewsletterCopyAsset.assetId} order by ${tfpNewsletterCopyAsset.assetId}) from ${tfpNewsletterCopyAsset} where ${tfpNewsletterCopyAsset.copyId} = ${tfpNewsletterCopy.id}), '{}')`,
      })
      .from(tfpNewsletterCopy)
      .where(eq(tfpNewsletterCopy.campaignId, campaign_id));
    return rows[0] ?? null;
  }

  /** Every copy, oldest first, with its record's headlines, for the public list. */
  public listPublicCopies() {
    return this.db
      .select({
        slug: tfpNewsletterCopy.slug,
        title: tfpNewsletterCopy.title,
        sentOn: tfpNewsletterCopy.sentOn,
        headlines: tfpNewsletter.headlines,
      })
      .from(tfpNewsletterCopy)
      .leftJoin(
        tfpNewsletter,
        eq(tfpNewsletter.url, tfpNewsletterCopy.newsletterUrl),
      )
      .orderBy(desc(tfpNewsletterCopy.sentOn), asc(tfpNewsletterCopy.slug));
  }

  /**
   * `base` if no copy has that address, else the first of base-2, base-3, …
   * that's free.
   */
  public async freeSlug(base: string) {
    const rows = await this.db
      .select({ slug: tfpNewsletterCopy.slug })
      .from(tfpNewsletterCopy)
      .where(
        or(
          eq(tfpNewsletterCopy.slug, base),
          like(tfpNewsletterCopy.slug, `${base}-%`),
        ),
      );
    const taken = new Set(rows.map((row) => row.slug));
    let slug = base;
    for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
    return slug;
  }

  /** Adds a copy and the images it shows, together. */
  public async insertCopy(copy: NewTfpNewsletterCopy, asset_ids: string[]) {
    await this.db.transaction(async (tx) => {
      await tx.insert(tfpNewsletterCopy).values(copy);
      if (asset_ids.length > 0) {
        await tx
          .insert(tfpNewsletterCopyAsset)
          .values(asset_ids.map((assetId) => ({ copyId: copy.id, assetId })));
      }
    });
  }

  /**
   * Points a copy at a new version of its page, and the images that shows,
   * together; links it to `newsletter_url` if it isn't linked yet. What was
   * changed on its page (title, date, address) stays.
   */
  public async replaceCopyPage(
    id: string,
    version: NewsletterPageVersion,
    asset_ids: string[],
    newsletter_url: string | null,
  ) {
    await this.db.transaction(async (tx) => {
      await tx
        .update(tfpNewsletterCopy)
        .set({
          ...version,
          newsletterUrl: sql`coalesce(${tfpNewsletterCopy.newsletterUrl}, ${newsletter_url})`,
          updatedAt: new Date(),
        })
        .where(eq(tfpNewsletterCopy.id, id));
      await tx
        .delete(tfpNewsletterCopyAsset)
        .where(eq(tfpNewsletterCopyAsset.copyId, id));
      if (asset_ids.length > 0) {
        await tx
          .insert(tfpNewsletterCopyAsset)
          .values(asset_ids.map((assetId) => ({ copyId: id, assetId })));
      }
    });
  }

  /**
   * Links a copy to a record, unless it's linked already or another copy has
   * the record. Whether it's linked to it now.
   */
  public async linkCopyIfUnlinked(id: string, newsletter_url: string) {
    try {
      const rows = await this.db
        .update(tfpNewsletterCopy)
        .set({ newsletterUrl: newsletter_url, updatedAt: new Date() })
        .where(
          and(
            eq(tfpNewsletterCopy.id, id),
            isNull(tfpNewsletterCopy.newsletterUrl),
          ),
        )
        .returning({ id: tfpNewsletterCopy.id });
      return rows.length > 0;
    } catch (error) {
      if (findDatabaseError(error)?.code === PG_UNIQUE_VIOLATION) return false;
      throw error;
    }
  }

  /** Changes a copy's title, date, address or record. Null if it's gone. */
  public async updateCopyDetails(id: string, details: NewsletterCopyDetails) {
    const rows = await this.db
      .update(tfpNewsletterCopy)
      .set({ ...details, updatedAt: new Date() })
      .where(eq(tfpNewsletterCopy.id, id))
      .returning({ id: tfpNewsletterCopy.id });
    return rows[0] ?? null;
  }

  /**
   * Deletes a copy. Returns where its page is and the images it showed, or
   * null if it was already gone.
   */
  public async deleteCopy(id: string) {
    return this.db.transaction(async (tx) => {
      const images = await tx
        .select({ id: tfpNewsletterCopyAsset.assetId })
        .from(tfpNewsletterCopyAsset)
        .where(eq(tfpNewsletterCopyAsset.copyId, id));
      const [deleted] = await tx
        .delete(tfpNewsletterCopy)
        .where(eq(tfpNewsletterCopy.id, id))
        .returning({ storageKey: tfpNewsletterCopy.storageKey });
      return deleted
        ? {
            storageKey: deleted.storageKey,
            assetIds: images.map((image) => image.id),
          }
        : null;
    });
  }

  // <-- Newsletter records -->

  /**
   * The record a campaign's page copies: the one whose link is the page's
   * Mailchimp link, or the campaign's archive link (…campaign-archive.com/
   * ?u=…&id={campaign}). With the copy it's linked to, if any.
   */
  public async findRecordForPage(
    campaign_id: string,
    mailchimp_url: string | null,
  ) {
    // The id is ten hex digits, checked when it was read from the page, so
    // it's safe inside the pattern.
    const archive_link = or(
      sql`${tfpNewsletter.url} ~* '^https?://[^/]*campaign-archive\\.com/' and ${tfpNewsletter.url} ~ ${`[?&]id=${campaign_id}(&|$)`}`,
      mailchimp_url ? eq(tfpNewsletter.url, mailchimp_url) : undefined,
    );
    const rows = await this.db
      .select({
        url: tfpNewsletter.url,
        sentOn: tfpNewsletter.sentOn,
        copyId: tfpNewsletterCopy.id,
      })
      .from(tfpNewsletter)
      .leftJoin(
        tfpNewsletterCopy,
        eq(tfpNewsletterCopy.newsletterUrl, tfpNewsletter.url),
      )
      .where(archive_link)
      .orderBy(asc(tfpNewsletter.url))
      .limit(1);
    return rows[0] ?? null;
  }

  /** The records no copy is linked to, newest first. */
  public listRecordsWithoutCopy() {
    return this.db
      .select({
        url: tfpNewsletter.url,
        sentOn: tfpNewsletter.sentOn,
        headlines: tfpNewsletter.headlines,
      })
      .from(tfpNewsletter)
      .leftJoin(
        tfpNewsletterCopy,
        eq(tfpNewsletterCopy.newsletterUrl, tfpNewsletter.url),
      )
      .where(isNull(tfpNewsletterCopy.id))
      .orderBy(desc(tfpNewsletter.sentOn), asc(tfpNewsletter.url));
  }

  /** The records a copy can be linked to: those without one, and its own. */
  public listRecordsFor(copy_id: string) {
    return this.db
      .select({
        url: tfpNewsletter.url,
        sentOn: tfpNewsletter.sentOn,
        headlines: tfpNewsletter.headlines,
      })
      .from(tfpNewsletter)
      .leftJoin(
        tfpNewsletterCopy,
        eq(tfpNewsletterCopy.newsletterUrl, tfpNewsletter.url),
      )
      .where(
        or(isNull(tfpNewsletterCopy.id), eq(tfpNewsletterCopy.id, copy_id)),
      )
      .orderBy(desc(tfpNewsletter.sentOn), asc(tfpNewsletter.url));
  }

  // <-- Images -->

  /** Which of `ids` are images in the archive. */
  public async findAssetIds(ids: string[]) {
    if (ids.length === 0) return new Set<string>();
    const rows = await this.db
      .select({ id: tfpNewsletterAsset.id })
      .from(tfpNewsletterAsset)
      .where(inArray(tfpNewsletterAsset.id, ids));
    return new Set(rows.map((row) => row.id));
  }

  /** Adds an image, unless it's there already (two uploads of the same one). */
  public async insertAsset(asset: typeof tfpNewsletterAsset.$inferInsert) {
    await this.db
      .insert(tfpNewsletterAsset)
      .values(asset)
      .onConflictDoNothing({ target: tfpNewsletterAsset.id });
  }

  /**
   * Deletes the images no copy shows, of those in `ids`, or of every image
   * added before `before`, and returns them, so their files can go too.
   * An image an upload starts using meanwhile makes this fail rather than
   * delete it (newsletter_copy_asset's foreign key).
   */
  public deleteUnusedAssets(scope: { ids: string[] } | { before: Date }) {
    if ("ids" in scope && scope.ids.length === 0) {
      return Promise.resolve([] as DeletedAsset[]);
    }
    return this.db
      .delete(tfpNewsletterAsset)
      .where(
        and(
          "ids" in scope
            ? inArray(tfpNewsletterAsset.id, scope.ids)
            : lt(tfpNewsletterAsset.createdAt, scope.before),
          notExists(
            this.db
              .select({ one: sql`1` })
              .from(tfpNewsletterCopyAsset)
              .where(eq(tfpNewsletterCopyAsset.assetId, tfpNewsletterAsset.id)),
          ),
        ),
      )
      .returning({
        id: tfpNewsletterAsset.id,
        storageKey: tfpNewsletterAsset.storageKey,
      });
  }

  // <-- Totals -->

  /** What the archive holds, for its dashboard page. */
  public async getOverview(unused_before: Date) {
    const unused = notExists(
      this.db
        .select({ one: sql`1` })
        .from(tfpNewsletterCopyAsset)
        .where(eq(tfpNewsletterCopyAsset.assetId, tfpNewsletterAsset.id)),
    );
    const [[copies], [images], [unused_images], [records]] = await Promise.all([
      this.db
        .select({
          count: count(),
          linked: count(tfpNewsletterCopy.newsletterUrl),
          bytes: sum(tfpNewsletterCopy.byteSize).mapWith(Number),
        })
        .from(tfpNewsletterCopy),
      this.db
        .select({
          count: count(),
          bytes: sum(tfpNewsletterAsset.byteSize).mapWith(Number),
        })
        .from(tfpNewsletterAsset),
      this.db
        .select({
          count: count(),
          bytes: sum(tfpNewsletterAsset.byteSize).mapWith(Number),
        })
        .from(tfpNewsletterAsset)
        .where(and(unused, lt(tfpNewsletterAsset.createdAt, unused_before))),
      this.db.select({ count: count() }).from(tfpNewsletter),
    ]);
    return {
      copies: copies?.count ?? 0,
      linked: copies?.linked ?? 0,
      copyBytes: copies?.bytes ?? 0,
      images: images?.count ?? 0,
      imageBytes: images?.bytes ?? 0,
      unusedImages: unused_images?.count ?? 0,
      unusedImageBytes: unused_images?.bytes ?? 0,
      records: records?.count ?? 0,
    };
  }

  /** When a copy was last added or changed, or null if there are none. */
  public async lastChangedAt() {
    const [row] = await this.db
      .select({ at: max(tfpNewsletterCopy.updatedAt) })
      .from(tfpNewsletterCopy);
    return row?.at ?? null;
  }
}
