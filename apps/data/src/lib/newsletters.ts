// Client-safe: the newsletter archive's addresses, limits and checks, shared
// by the Newsletters pages, their uploader and the server. The archive holds
// copies of TFP's newsletters as Mailchimp archived them, cleaned (see
// server/newsletters/clean.server.ts) and readable by anyone at
// NEWSLETTER_ARCHIVE_PATH.
import * as z from "zod";

/** Where the public reads the archive: the list, and each newsletter below it. */
export const NEWSLETTER_ARCHIVE_PATH = "/tfp/newsletters";

/** A newsletter's public address, e.g. /tfp/newsletters/2025-09-19. */
export const newsletterPath = (slug: string) =>
  `${NEWSLETTER_ARCHIVE_PATH}/${slug}`;

/** An archived image's public address. */
export const newsletterAssetPath = (id: string) =>
  `${NEWSLETTER_ARCHIVE_PATH}/assets/${id}`;

/**
 * The stylesheet that stands in for Google Fonts, with the font files next to
 * it (in public/, so served as they are).
 */
export const NEWSLETTER_FONTS_PATH = `${NEWSLETTER_ARCHIVE_PATH}/fonts/fonts.css`;

/** The largest page the archive takes: 2 MB (TFP's largest is 290 KB). */
export const NEWSLETTER_PAGE_MAX_BYTES = 2 * 1024 * 1024;
/** The largest image: 10 MB (TFP's largest is 0.9 MB). */
export const NEWSLETTER_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

/**
 * The image types the archive keeps, told apart by their contents. SVG isn't
 * one: it can carry scripts.
 */
export const NEWSLETTER_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
] as const;
export type NewsletterImageType = (typeof NEWSLETTER_IMAGE_TYPES)[number];

/**
 * An image's id: the first 32 hex digits of its SHA-256, so an image several
 * newsletters use is stored once, and its address never changes.
 */
export const NEWSLETTER_ASSET_ID_LENGTH = 32;
export const newsletterAssetIdSchema = z
  .string()
  .regex(/^[0-9a-f]{32}$/, "Not an image id");

/** Names the archive's own paths use, which a newsletter's address can't. */
const RESERVED_SLUGS = ["assets", "fonts"];

/** The last part of a newsletter's address, e.g. "2025-09-19". */
export const newsletterSlugSchema = z
  .string()
  .trim()
  .min(1, "Give it an address")
  .max(64, "Keep it under 64 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Use lowercase letters, numbers and single dashes",
  )
  .refine((slug) => !RESERVED_SLUGS.includes(slug), "That address is taken");

/** A date, YYYY-MM-DD, that's on the calendar. */
export const isoDateSchema = z.iso.date("Use a date, YYYY-MM-DD");

export const newsletterCopyIdSchema = z.object({ id: z.uuid() });

/** What can be changed about a copy on its page. */
export const newsletterCopyUpdateSchema = z.object({
  id: z.uuid(),
  title: z
    .string()
    .trim()
    .min(1, "Give it a title")
    .max(300, "Keep it under 300 characters"),
  sentOn: isoDateSchema,
  slug: newsletterSlugSchema,
  /** The newsletter record it's a copy of (its link), or null for none. */
  newsletterUrl: z.string().min(1).nullable(),
});
export type NewsletterCopyUpdate = z.infer<typeof newsletterCopyUpdateSchema>;

/** Up to this many image ids in one check (TFP's archive has 279 images). */
export const NEWSLETTER_ASSET_CHECK_MAX = 5000;

export const newsletterAssetCheckSchema = z.object({
  ids: z.array(newsletterAssetIdSchema).max(NEWSLETTER_ASSET_CHECK_MAX),
});

// <-- Reading an upload (in the browser, before anything is sent) -->

/** A newsletter's page: an HTML file. */
export function isNewsletterPageName(name: string) {
  return /\.html?$/i.test(name.trim());
}

/**
 * Whether to skip a file of a picked folder: anything in a hidden folder
 * (.git), installed packages, or a build's output, which holds processed
 * copies of the pages.
 */
export function isIgnoredUploadPath(relative_path: string) {
  return relative_path
    .split("/")
    .slice(0, -1)
    .some(
      (folder) =>
        folder.startsWith(".") ||
        folder === "node_modules" ||
        folder === "dist" ||
        folder === "out",
    );
}

/**
 * The images a page points to on its own server: the root-relative paths in
 * its src and background attributes, e.g. "/tQ8nyIEq1RTZONdYgqVaN". The
 * archive's scraper saved each image under such a name in public/. The server
 * reads the page properly; this only picks which files to send.
 */
export function referencedPaths(html: string) {
  const paths = new Set<string>();
  const pattern = /\s(?:src|background)\s*=\s*(["'])(\/(?!\/)[^"']*)\1/gi;
  for (const match of html.matchAll(pattern)) {
    if (match[2]) paths.add(decodeEntities(match[2]));
  }
  return [...paths];
}

/** The & entities an attribute's value can hold, which is all a path needs. */
function decodeEntities(value: string) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"');
}

/**
 * The file name a root-relative path names: its last part, without any query
 * or fragment, e.g. "/img/logo.png?v=2" names "logo.png".
 */
export function fileNameForPath(path: string) {
  const name = path.split(/[?#]/)[0]?.split("/").pop() ?? "";
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

// <-- Showing them -->

const SENT_ON = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

/** A date as words, e.g. "September 19, 2025", the same wherever it's read. */
export function formatSentOn(date: string) {
  return SENT_ON.format(new Date(`${date}T00:00:00Z`));
}
