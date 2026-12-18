// Server-only: adding to the newsletter archive. The Newsletters page uploads
// a folder in two steps: each image the pages use (storeNewsletterImage),
// then each page (storeNewsletterPage), which is cleaned (clean.server.ts),
// stored, and linked to its newsletter record.
//
// Files go in the resources bucket under tfp/newsletters/. An image is kept
// once, at a key made from its contents, so its public address never
// changes. Each version of a page gets its own key, written before the
// database points at it, so a reader always gets a page whose images exist.
import { createHash } from "node:crypto";
import { v7 as uuidv7 } from "uuid";
import {
  isoDateSchema,
  NEWSLETTER_ASSET_ID_LENGTH,
  type NewsletterImageType,
} from "../../lib/newsletters";
import {
  findDatabaseError,
  PG_FOREIGN_KEY_VIOLATION,
  PG_UNIQUE_VIOLATION,
} from "../database/errors.server";
import type {
  DeletedAsset,
  NewsletterArchiveRepository,
} from "../repositories/newsletter-archive.repository.server";
import type { ResourceStorage } from "../storage.server";
import { cleanNewsletter } from "./clean.server";

export const assetStorageKey = (id: string) => `tfp/newsletters/assets/${id}`;

const pageStorageKey = (copy_id: string, sha256: string) =>
  `tfp/newsletters/pages/${copy_id}/${sha256.slice(0, 16)}.html`;

const PAGE_CONTENT_TYPE = "text/html; charset=utf-8";

/** An upload the archive refuses, with the HTTP status to answer with. */
export class NewsletterUploadError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "NewsletterUploadError";
  }
}

export interface ArchiveServices {
  archive: NewsletterArchiveRepository;
  storage: ResourceStorage;
}

const sha256Hex = (bytes: Uint8Array | string) =>
  createHash("sha256").update(bytes).digest("hex");

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/** An image's type, from its first bytes, or null if it's none the archive keeps. */
export function sniffImageType(bytes: Uint8Array): NewsletterImageType | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (
    startsWith(bytes, ascii("GIF87a")) ||
    startsWith(bytes, ascii("GIF89a"))
  ) {
    return "image/gif";
  }
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) {
    return "image/webp";
  }
  return null;
}

/** Stores an image, unless the archive has it already. Returns its id. */
export async function storeNewsletterImage(
  { archive, storage }: ArchiveServices,
  file: { name: string; bytes: Uint8Array },
) {
  const content_type = sniffImageType(file.bytes);
  if (!content_type) {
    throw new NewsletterUploadError(
      `${file.name} isn't a PNG, JPEG, GIF or WebP image, so it wasn't kept.`,
    );
  }
  const id = sha256Hex(file.bytes).slice(0, NEWSLETTER_ASSET_ID_LENGTH);
  if ((await archive.findAssetIds([id])).has(id)) {
    return { id, status: "exists" as const };
  }
  const storage_key = assetStorageKey(id);
  await storage.put(storage_key, file.bytes, content_type);
  await archive.insertAsset({
    id,
    contentType: content_type,
    byteSize: file.bytes.byteLength,
    storageKey: storage_key,
  });
  return { id, status: "added" as const };
}

/** The date a file's name starts with, e.g. "2025-09-19.html", or null. */
function dateFromFileName(file_name: string) {
  const name = file_name.split("/").pop() ?? "";
  const date = /^(\d{4}-\d{2}-\d{2})(?!\d)/.exec(name)?.[1];
  return date && isoDateSchema.safeParse(date).success ? date : null;
}

function sameList(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

export interface PageUpload {
  fileName: string;
  bytes: Uint8Array;
  /** Each image path the page uses, as written there, to its id. */
  assets: Record<string, string>;
  uploadedBy: string;
}

export interface PageUploadResult {
  status: "added" | "replaced" | "unchanged";
  copy: { id: string; slug: string; title: string; sentOn: string };
  /** Whether it's linked to a newsletter record. */
  linked: boolean;
  /** Images it points to that weren't uploaded, as it wrote them. */
  missingImages: string[];
}

/**
 * Cleans a page and adds it to the archive, or replaces the copy of the same
 * campaign. A new copy is addressed by the date its file is named for (or
 * its record's date), and linked to its record when that's free.
 */
export async function storeNewsletterPage(
  services: ArchiveServices,
  upload: PageUpload,
): Promise<PageUploadResult> {
  const { archive, storage } = services;
  let source: string;
  try {
    source = new TextDecoder("utf-8", { fatal: true }).decode(upload.bytes);
  } catch {
    throw new NewsletterUploadError(
      `${upload.fileName} isn't UTF-8 text, so it can't be a newsletter page.`,
    );
  }

  // Only images the archive has; any other is left out like a missing one.
  const known = await archive.findAssetIds(Object.values(upload.assets));
  const assets = new Map(
    Object.entries(upload.assets).filter(([, id]) => known.has(id)),
  );
  const cleaned = cleanNewsletter(source, assets);
  if (!cleaned.campaignId) {
    throw new NewsletterUploadError(
      `${upload.fileName} doesn't look like a page from Mailchimp's archive: it doesn't name its campaign.`,
    );
  }

  const html = new TextEncoder().encode(cleaned.html);
  const sha256 = sha256Hex(html);
  const [existing, record] = await Promise.all([
    archive.findCopyByCampaign(cleaned.campaignId),
    archive.findRecordForPage(cleaned.campaignId, cleaned.mailchimpUrl),
  ]);
  const free_record = record && !record.copyId ? record.url : null;
  const version = {
    fileName: upload.fileName,
    sha256,
    byteSize: html.byteLength,
    missingImages: cleaned.missingImages,
    mailchimpUrl: cleaned.mailchimpUrl,
    uploadedBy: upload.uploadedBy,
  };

  if (existing) {
    const summary = {
      id: existing.id,
      slug: existing.slug,
      title: existing.title,
      sentOn: existing.sentOn,
    };
    if (
      existing.sha256 === sha256 &&
      sameList(existing.missingImages, cleaned.missingImages)
    ) {
      const linked =
        existing.newsletterUrl !== null ||
        (free_record !== null &&
          (await archive.linkCopyIfUnlinked(existing.id, free_record)));
      return {
        status: "unchanged",
        copy: summary,
        linked,
        missingImages: cleaned.missingImages,
      };
    }

    const storage_key = pageStorageKey(existing.id, sha256);
    await storage.put(storage_key, html, PAGE_CONTENT_TYPE);
    try {
      await archive.replaceCopyPage(
        existing.id,
        { ...version, storageKey: storage_key },
        cleaned.assetIds,
        free_record,
      );
    } catch (error) {
      if (storage_key !== existing.storageKey) {
        await deleteFiles(storage, [storage_key]);
      }
      throw uploadFailure(upload.fileName, error);
    }
    if (storage_key !== existing.storageKey) {
      await deleteFiles(storage, [existing.storageKey]);
    }
    const dropped = existing.assetIds.filter(
      (id) => !cleaned.assetIds.includes(id),
    );
    await removeUnusedImages(services, { ids: dropped });
    return {
      status: "replaced",
      copy: summary,
      linked: existing.newsletterUrl !== null || free_record !== null,
      missingImages: cleaned.missingImages,
    };
  }

  const sent_on = dateFromFileName(upload.fileName) ?? record?.sentOn ?? null;
  if (!sent_on) {
    throw new NewsletterUploadError(
      `Couldn't tell when ${upload.fileName} was sent. Name it for the date, e.g. 2025-09-19.html, and upload it again.`,
    );
  }
  const id = uuidv7();
  const title = cleaned.title ?? upload.fileName;
  const storage_key = pageStorageKey(id, sha256);
  await storage.put(storage_key, html, PAGE_CONTENT_TYPE);

  let newsletter_url = free_record;
  // A clash with another upload of the moment: a copy that just took the
  // address or the record. Tried again with the next free address, or
  // without the record.
  for (let attempt = 1; ; attempt += 1) {
    const slug = await archive.freeSlug(sent_on);
    try {
      await archive.insertCopy(
        {
          id,
          slug,
          campaignId: cleaned.campaignId,
          newsletterUrl: newsletter_url,
          title,
          sentOn: sent_on,
          storageKey: storage_key,
          ...version,
        },
        cleaned.assetIds,
      );
      return {
        status: "added",
        copy: { id, slug, title, sentOn: sent_on },
        linked: newsletter_url !== null,
        missingImages: cleaned.missingImages,
      };
    } catch (error) {
      const constraint = findDatabaseError(error)?.constraint;
      if (attempt < 3 && constraint === "newsletter_copy_slug_key") continue;
      if (attempt < 3 && constraint === "newsletter_copy_newsletter_url_key") {
        newsletter_url = null;
        continue;
      }
      await deleteFiles(storage, [storage_key]);
      throw uploadFailure(upload.fileName, error);
    }
  }
}

/** A failed write as an error worth showing, or the error itself. */
function uploadFailure(file_name: string, error: unknown) {
  const found = findDatabaseError(error);
  if (
    found?.code === PG_UNIQUE_VIOLATION &&
    found.constraint === "newsletter_copy_campaign_id_key"
  ) {
    return new NewsletterUploadError(
      `${file_name} was being uploaded twice at once. Upload it again.`,
      409,
    );
  }
  if (found?.code === PG_FOREIGN_KEY_VIOLATION) {
    return new NewsletterUploadError(
      `Some of ${file_name}'s images were deleted while it uploaded. Upload it again.`,
      409,
    );
  }
  return error;
}

/** Deletes files, logging rather than failing: they only take up space. */
async function deleteFiles(storage: ResourceStorage, keys: string[]) {
  for (const key of keys) {
    try {
      await storage.delete(key);
    } catch (error) {
      console.error(`Couldn't delete ${key} from the bucket.`, error);
    }
  }
}

/**
 * Deletes images no copy shows anymore, of those in `ids` (e.g. a deleted
 * copy's), or of every image added before `before`, and then their files.
 * Returns what was deleted. If an upload starts using one meanwhile, nothing
 * is deleted (and that's logged), since the images are still wanted.
 */
export async function removeUnusedImages(
  { archive, storage }: ArchiveServices,
  scope: { ids: string[] } | { before: Date },
): Promise<DeletedAsset[]> {
  let deleted: DeletedAsset[];
  try {
    deleted = await archive.deleteUnusedAssets(scope);
  } catch (error) {
    if (findDatabaseError(error)?.code !== PG_FOREIGN_KEY_VIOLATION)
      throw error;
    console.warn("Unused newsletter images were kept: an upload used one.");
    return [];
  }
  await deleteFiles(
    storage,
    deleted.map((asset) => asset.storageKey),
  );
  return deleted;
}
