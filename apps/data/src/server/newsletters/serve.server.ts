// Server-only: the newsletter archive's public pages and images, as the
// routes under /tfp/newsletters answer them. Anyone can read them; nothing
// here needs a session.
//
// A page is someone else's HTML, cleaned (clean.server.ts) but still served
// from this app's origin, so its Content-Security-Policy sandboxes it: it
// runs no scripts and gets an origin of its own, so nothing on it can reach
// the dashboard's session even if the cleaning missed something. It can show
// only this app's images, styles and fonts.
import {
  formatSentOn,
  NEWSLETTER_ARCHIVE_PATH,
  NEWSLETTER_IMAGE_TYPES,
  newsletterAssetIdSchema,
  newsletterSlugSchema,
} from "../../lib/newsletters";
import { db } from "../database/index.server";
import { getServerEnv } from "../env.server";
import { NewsletterArchiveRepository } from "../repositories/newsletter-archive.repository.server";
import { getResourceStorage } from "../storage.server";
import { ARCHIVE_BAR_MARKER, TITLE_MARKER } from "./clean.server";
import { assetStorageKey } from "./upload.server";

/** Pages can change (their details, or a new upload), so they're cached briefly. */
const PAGE_CACHE = "public, max-age=300";
/** An image's address comes from its contents, so it never changes. */
const IMAGE_CACHE = "public, max-age=31536000, immutable";
/**
 * The archive stays out of search results, as the rest of the app does:
 * robots.txt keeps crawlers out, and this is for the ones that come anyway.
 */
const NO_INDEX = "noindex, nofollow";

function pageHeaders() {
  // 'self' as well as the origin: a sandboxed page's own origin is opaque,
  // and browsers differ on whether 'self' still means the server's.
  const { origin } = getServerEnv();
  return {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": [
      // Links still open, in this tab or (target=_blank) a new one, which
      // isn't sandboxed.
      "sandbox allow-popups allow-popups-to-escape-sandbox",
      "default-src 'none'",
      `img-src 'self' ${origin} data:`,
      `style-src 'self' ${origin} 'unsafe-inline'`,
      `font-src 'self' ${origin}`,
      "base-uri 'none'",
      "form-action 'none'",
    ].join("; "),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Robots-Tag": NO_INDEX,
  };
}

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** A page of the archive's own, for when a newsletter can't be shown. */
function messagePage(status: number, title: string, message: string) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:48px 16px;background:#171717;color:#f5f5f5;font:16px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<main style="max-width:36rem;margin:0 auto">
<h1 style="font-size:1.5rem;margin:0 0 8px">${escapeHtml(title)}</h1>
<p style="margin:0 0 16px">${escapeHtml(message)}</p>
<p style="margin:0"><a href="${NEWSLETTER_ARCHIVE_PATH}" style="color:#fff">All of TFP's newsletters</a></p>
</main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { ...pageHeaders(), "Cache-Control": "no-store" },
  });
}

/**
 * The bar at the top of each page, where Mailchimp's archive bar was: back
 * to the list, and when it was sent. Its styles are inline, so the
 * newsletter's own stylesheet can't change it.
 */
function archiveBar(sent_on: string) {
  const font =
    "font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.4;";
  return [
    `<nav aria-label="Newsletter archive" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 16px;margin:0;padding:10px 16px;background:#171717;color:#e5e5e5;text-align:left;${font}">`,
    `<a href="${NEWSLETTER_ARCHIVE_PATH}" style="color:#ffffff;font-weight:600;text-decoration:underline;${font}">&larr; TFP newsletters</a>`,
    `<span style="color:#e5e5e5;${font}">Sent ${escapeHtml(formatSentOn(sent_on))} &middot; Archived by the Digital Queer Collective</span>`,
    "</nav>",
  ].join("");
}

/** GET /tfp/newsletters/{slug}: the newsletter, with the archive bar. */
export async function newsletterPageResponse(slug: string) {
  const not_found = () =>
    messagePage(
      404,
      "Newsletter not found",
      "That newsletter isn't in the archive. It may have moved.",
    );
  if (!newsletterSlugSchema.safeParse(slug).success) return not_found();
  const copy = await new NewsletterArchiveRepository(db).findCopyBySlug(slug);
  if (!copy) return not_found();

  const { storage } = getResourceStorage();
  let bytes: Uint8Array | null = null;
  try {
    bytes = storage ? await storage.read(copy.storageKey) : null;
  } catch (error) {
    console.error(
      `Couldn't read the newsletter ${slug} from the bucket.`,
      error,
    );
  }
  if (!bytes) {
    return messagePage(
      503,
      "Newsletter unavailable",
      "That newsletter can't be shown right now. Try again later.",
    );
  }
  const html = new TextDecoder()
    .decode(bytes)
    // Replaced by functions, so a "$" in a title is just a "$".
    .replace(TITLE_MARKER, () => `<title>${escapeHtml(copy.title)}</title>`)
    .replace(ARCHIVE_BAR_MARKER, () => archiveBar(copy.sentOn));
  return new Response(html, {
    headers: { ...pageHeaders(), "Cache-Control": PAGE_CACHE },
  });
}

/** GET /tfp/newsletters/assets/{id}: an image the newsletters show. */
export async function newsletterAssetResponse(id: string) {
  const not_found = () =>
    new Response("Not found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  if (!newsletterAssetIdSchema.safeParse(id).success) return not_found();

  const { storage } = getResourceStorage();
  let image: Awaited<ReturnType<NonNullable<typeof storage>["get"]>> = null;
  try {
    image = storage ? await storage.get(assetStorageKey(id)) : null;
  } catch (error) {
    console.error(`Couldn't read the newsletter image ${id}.`, error);
    return new Response("Unavailable", { status: 503 });
  }
  const content_type = image?.contentType.split(";")[0]?.trim() ?? "";
  if (
    !image ||
    !(NEWSLETTER_IMAGE_TYPES as readonly string[]).includes(content_type)
  ) {
    return not_found();
  }
  // The SDK's bytes are a plain ArrayBuffer's; its types just don't say so.
  return new Response(image.bytes as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": content_type,
      "Content-Length": String(image.bytes.byteLength),
      "Cache-Control": IMAGE_CACHE,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": NO_INDEX,
    },
  });
}
