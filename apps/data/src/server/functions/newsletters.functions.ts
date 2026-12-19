import { ensure_admin_middleware } from "@dqc/auth/middleware";
import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import * as z from "zod";
import { formatBytes } from "@/lib/imports";
import {
  isNewsletterPageName,
  NEWSLETTER_ASSET_CHECK_MAX,
  NEWSLETTER_IMAGE_MAX_BYTES,
  NEWSLETTER_PAGE_MAX_BYTES,
  newsletterAssetCheckSchema,
  newsletterAssetIdSchema,
  newsletterCopyIdSchema,
  newsletterCopyUpdateSchema,
} from "@/lib/newsletters";
import {
  findDatabaseError,
  PG_FOREIGN_KEY_VIOLATION,
  PG_UNIQUE_VIOLATION,
} from "@/server/database/errors.server";
import { newsletter_archive_middleware } from "@/server/middleware/newsletter-archive.middleware";
import {
  NewsletterUploadError,
  removeUnusedImages,
  storeNewsletterImage,
  storeNewsletterPage,
} from "@/server/newsletters/upload.server";
import {
  getResourceStorage,
  requireResourceStorage,
  storageError,
} from "@/server/storage.server";

/**
 * Images added this recently may belong to an upload still under way, so
 * they don't count as unused yet.
 */
const UNUSED_IMAGE_AGE_MS = 60 * 60 * 1000;

/** The file in an upload's form data, checked for size. */
function readFileForm(data: unknown, max_bytes: number) {
  if (!(data instanceof FormData)) throw new Error("Expected a form.");
  const file = data.get("file");
  if (!(file instanceof File)) throw new Error("No file was sent.");
  // Names come from the browser, for messages only; keys are made here.
  const name = file.name.trim().slice(0, 255) || "The file";
  if (file.size === 0) throw new Error(`${name} is empty.`);
  if (file.size > max_bytes) {
    throw new Error(`${name} is over ${formatBytes(max_bytes)}.`);
  }
  return { form: data, file, name };
}

/**
 * An upload's failure as an error for the admin: why it was refused (with
 * its status), or that storage couldn't be reached.
 */
function uploadError(error: unknown) {
  if (error instanceof NewsletterUploadError) {
    setResponseStatus(error.status);
    return new Error(error.message);
  }
  if (findDatabaseError(error)) return error;
  return storageError(error);
}

/** The Newsletters page: what the archive holds, and what's missing. */
export const getNewsletterArchive = createServerFn({ method: "GET" })
  .middleware([ensure_admin_middleware, newsletter_archive_middleware])
  .handler(async ({ context }) => {
    const { storage, missing } = getResourceStorage();
    const [overview, copies, records] = await Promise.all([
      context.newsletterArchive.getOverview(
        new Date(Date.now() - UNUSED_IMAGE_AGE_MS),
      ),
      context.newsletterArchive.listCopies(),
      context.newsletterArchive.listRecordsWithoutCopy(),
    ]);
    return {
      overview,
      copies,
      records,
      setup: { can_upload: storage !== null, missing_storage: missing },
    };
  });

/** Which of these images the archive has, so an upload can skip them. */
export const checkNewsletterImages = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, newsletter_archive_middleware])
  .validator(newsletterAssetCheckSchema)
  .handler(async ({ context, data }) => ({
    existing: [...(await context.newsletterArchive.findAssetIds(data.ids))],
  }));

/** Step 1 of an upload, for each image: stores it, unless it's there. */
export const uploadNewsletterImage = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, newsletter_archive_middleware])
  .validator((data: FormData) => readFileForm(data, NEWSLETTER_IMAGE_MAX_BYTES))
  .handler(async ({ context, data }) => {
    const storage = requireResourceStorage();
    try {
      return await storeNewsletterImage(
        { archive: context.newsletterArchive, storage },
        {
          name: data.name,
          bytes: new Uint8Array(await data.file.arrayBuffer()),
        },
      );
    } catch (error) {
      throw uploadError(error);
    }
  });

/** Each image path a page uses, as written there, to the image's id. */
const pageAssetsSchema = z
  .record(z.string().min(1).max(2048), newsletterAssetIdSchema)
  .refine(
    (assets) => Object.keys(assets).length <= NEWSLETTER_ASSET_CHECK_MAX,
    "Too many images",
  );

/**
 * Step 2, for each page: cleans it, and adds it to the archive or replaces
 * the copy of its campaign. The form has the page as `file`, and its images
 * as `assets`, JSON for pageAssetsSchema.
 */
export const uploadNewsletterPage = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, newsletter_archive_middleware])
  .validator((data: FormData) => {
    const { form, file, name } = readFileForm(data, NEWSLETTER_PAGE_MAX_BYTES);
    if (!isNewsletterPageName(name)) {
      throw new Error(`${name} isn't an HTML file.`);
    }
    const assets = form.get("assets");
    let parsed: unknown;
    try {
      parsed = JSON.parse(typeof assets === "string" ? assets : "{}");
    } catch {
      throw new Error("The page's images weren't readable.");
    }
    return { file, name, assets: pageAssetsSchema.parse(parsed) };
  })
  .handler(async ({ context, data }) => {
    const storage = requireResourceStorage();
    try {
      return await storeNewsletterPage(
        { archive: context.newsletterArchive, storage },
        {
          fileName: data.name,
          bytes: new Uint8Array(await data.file.arrayBuffer()),
          assets: data.assets,
          uploadedBy: context.user.id,
        },
      );
    } catch (error) {
      throw uploadError(error);
    }
  });

/** A copy's page: its details, and the records it can be linked to. */
export const getNewsletterCopy = createServerFn({ method: "GET" })
  .middleware([ensure_admin_middleware, newsletter_archive_middleware])
  .validator(newsletterCopyIdSchema)
  .handler(async ({ context, data }) => {
    const [copy, records] = await Promise.all([
      context.newsletterArchive.getCopy(data.id),
      context.newsletterArchive.listRecordsFor(data.id),
    ]);
    if (!copy) throw notFound();
    return {
      copy: {
        id: copy.id,
        slug: copy.slug,
        title: copy.title,
        sentOn: copy.sentOn,
        campaignId: copy.campaignId,
        mailchimpUrl: copy.mailchimpUrl,
        newsletterUrl: copy.newsletterUrl,
        fileName: copy.fileName,
        byteSize: copy.byteSize,
        imageCount: copy.imageCount,
        missingImages: copy.missingImages,
        uploadedBy: copy.uploadedByName,
        createdAt: copy.createdAt,
        updatedAt: copy.updatedAt,
      },
      records,
    };
  });

/** Changes a copy's title, date, address or record. */
export const updateNewsletterCopy = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, newsletter_archive_middleware])
  .validator(newsletterCopyUpdateSchema)
  .handler(async ({ context, data }) => {
    const { id, ...details } = data;
    try {
      const updated = await context.newsletterArchive.updateCopyDetails(
        id,
        details,
      );
      if (!updated) throw notFound();
    } catch (error) {
      const found = findDatabaseError(error);
      if (found?.code === PG_UNIQUE_VIOLATION) {
        setResponseStatus(409);
        throw new Error(
          found.constraint === "newsletter_copy_slug_key"
            ? `Another newsletter is at …/${details.slug}. Pick another address.`
            : "Another copy is linked to that record.",
        );
      }
      if (found?.code === PG_FOREIGN_KEY_VIOLATION) {
        setResponseStatus(409);
        throw new Error("That newsletter record isn't in the archive anymore.");
      }
      throw error;
    }
    return { success: true };
  });

/**
 * Deletes a copy: its page leaves the bucket, and so do its images, unless
 * another copy shows them.
 */
export const deleteNewsletterCopy = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, newsletter_archive_middleware])
  .validator(newsletterCopyIdSchema)
  .handler(async ({ context, data }) => {
    const storage = requireResourceStorage();
    const deleted = await context.newsletterArchive.deleteCopy(data.id);
    if (!deleted) return { success: true };
    try {
      await storage.delete(deleted.storageKey);
    } catch (error) {
      console.error(
        "Couldn't delete a newsletter's page from the bucket.",
        error,
      );
    }
    await removeUnusedImages(
      { archive: context.newsletterArchive, storage },
      { ids: deleted.assetIds },
    );
    return { success: true };
  });

/** Deletes the images no copy shows (left by failed uploads, say). */
export const deleteUnusedNewsletterImages = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, newsletter_archive_middleware])
  .handler(async ({ context }) => {
    const storage = requireResourceStorage();
    const deleted = await removeUnusedImages(
      { archive: context.newsletterArchive, storage },
      { before: new Date(Date.now() - UNUSED_IMAGE_AGE_MS) },
    );
    return { deleted: deleted.length };
  });

/** The public list at /tfp/newsletters: every copy, newest first. */
export const listPublicNewsletters = createServerFn({ method: "GET" })
  .middleware([newsletter_archive_middleware])
  .handler(({ context }) => context.newsletterArchive.listPublicCopies());
