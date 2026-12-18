// Server-only: turns a newsletter page from Mailchimp's archive (as the
// newsletter-archive repo's scraper saved it) into the archive's copy. The
// email itself is kept as it was sent; what goes is everything that ran or
// reported back:
//
// - Mailchimp's archive bar (share, subscribe, translate) and its stylesheet,
//   scripts (jQuery and the bar's), forms and embeds, event handlers, and
//   javascript: links
// - Google Fonts, replaced by the archive's copy of the same fonts
// - subscribers' ids (e=…) in Mailchimp links
// - images from anywhere but the upload: each image the page points to is
//   replaced by the archive's copy, or left out (and reported) if it wasn't
//   uploaded
//
// The page is also served with a Content-Security-Policy that sandboxes it
// and blocks scripts (see serve.server.ts), so anything missed here still
// can't run.
import {
  type DefaultTreeAdapterTypes,
  defaultTreeAdapter,
  parse,
  serialize,
} from "parse5";
import {
  NEWSLETTER_FONTS_PATH,
  newsletterAssetPath,
} from "../../lib/newsletters";

type Node = DefaultTreeAdapterTypes.Node;
type ParentNode = DefaultTreeAdapterTypes.ParentNode;
type Element = DefaultTreeAdapterTypes.Element;

/**
 * Where the archive bar goes, as the body's first child. The bar is added
 * when the page is served (serve.server.ts), so changing it never needs the
 * pages uploaded again.
 */
export const ARCHIVE_BAR_MARKER = "<!--dqc-archive-bar-->";

/**
 * Where the page's <title> goes, in its head. It's the copy's title, which
 * can be changed on its page, so it's also added when the page is served.
 */
export const TITLE_MARKER = "<!--dqc-title-->";

export interface CleanedNewsletter {
  html: string;
  /** From its <title> (or og:title), with its spaces tidied. */
  title: string | null;
  /** Mailchimp's id for the campaign, e.g. "932e9173be". */
  campaignId: string | null;
  /** Its own link on Mailchimp, e.g. https://mailchi.mp/…/9-19-25. */
  mailchimpUrl: string | null;
  /** The archive's images it shows, each once. */
  assetIds: string[];
  /** The images it pointed to that weren't uploaded, as it wrote them. */
  missingImages: string[];
}

/**
 * Elements dropped with everything in them. Inline SVG and MathML go too: no
 * newsletter uses them, and markup inside them can parse differently in the
 * browser than it did here, bringing back what was removed.
 */
const DROPPED_ELEMENTS = new Set([
  "script",
  "noscript",
  "template",
  "svg",
  "math",
  "xmp",
  "noembed",
  "noframes",
  "plaintext",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "portal",
  "form",
  "input",
  "button",
  "select",
  "textarea",
  "base",
]);

/** Attributes that hold a URL, which mustn't be a script or a document. */
const URL_ATTRIBUTES = new Set([
  "href",
  "src",
  "background",
  "poster",
  "cite",
  "action",
  "longdesc",
  "lowsrc",
  "dynsrc",
  "xlink:href",
]);

/** Attributes that run or fetch something, whatever their element. */
const DROPPED_ATTRIBUTES = new Set([
  "srcdoc",
  "srcset",
  "formaction",
  "ping",
  "nonce",
  "integrity",
]);

/** Mailchimp's hosts, whose links can carry a subscriber's id. */
const MAILCHIMP_HOST =
  /(^|\.)(list-manage\.com|mailchi\.mp|campaign-archive\.com|mailchimp\.com|eepurl\.com)$/i;

/** A Mailchimp campaign or list id. */
const MAILCHIMP_ID = /^[0-9a-f]{10}$/;

/** Images a page can carry inline; anything else as data: is dropped. */
const DATA_IMAGE = /^data:image\/(png|jpeg|gif|webp)[;,]/i;

function getAttribute(element: Element, name: string) {
  return element.attrs.find((attr) => attr.name === name)?.value ?? null;
}

function setAttribute(element: Element, name: string, value: string) {
  const attr = element.attrs.find((item) => item.name === name);
  if (attr) attr.value = value;
  else element.attrs.push({ name, value });
}

function removeAttribute(element: Element, name: string) {
  element.attrs = element.attrs.filter((attr) => attr.name !== name);
}

function isElement(node: Node): node is Element {
  return "tagName" in node;
}

function childrenOf(node: Node): Node[] {
  return "childNodes" in node ? node.childNodes : [];
}

/** Every element under `root`, in document order. */
function* elements(root: Node): Generator<Element> {
  for (const child of [...childrenOf(root)]) {
    if (isElement(child)) yield child;
    yield* elements(child);
  }
}

function findElement(root: Node, test: (element: Element) => boolean) {
  for (const element of elements(root)) {
    if (test(element)) return element;
  }
  return null;
}

function textOf(node: Node): string {
  if (node.nodeName === "#text" && "value" in node) return node.value;
  return childrenOf(node).map(textOf).join("");
}

function tidy(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

function tryUrl(value: string) {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/**
 * Whether a URL would run a script or open a document rather than go
 * somewhere: javascript:, vbscript: and data:, however they're disguised
 * (browsers ignore whitespace and control characters in the scheme).
 */
function isScriptOrDataUrl(value: string) {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: they're what's being removed
  const scheme = value.replace(/[\u0000- ]/g, "").toLowerCase();
  return /^(javascript|vbscript|data):/.test(scheme);
}

/**
 * The campaign's id, from Mailchimp's links on the page: the c= of the
 * profile and unsubscribe links, or else the id= of the campaign's own
 * archive link (which the archive bar's translate links carry).
 */
function findCampaignId(hrefs: string[]) {
  for (const href of hrefs) {
    const url = tryUrl(href);
    const c = url?.searchParams.get("c");
    if (
      url?.hostname.endsWith("list-manage.com") &&
      c &&
      MAILCHIMP_ID.test(c)
    ) {
      return c;
    }
  }
  for (const href of hrefs) {
    const url = tryUrl(href);
    if (!url) continue;
    const inner = url.searchParams.get("u");
    for (const candidate of [url, inner ? tryUrl(inner) : null]) {
      const id = candidate?.searchParams.get("id");
      if (
        candidate?.hostname.endsWith("campaign-archive.com") &&
        candidate.pathname === "/" &&
        id &&
        MAILCHIMP_ID.test(id)
      ) {
        return id;
      }
    }
  }
  return null;
}

/** A Mailchimp link without the subscriber id it was sent with, if it had one. */
function withoutSubscriberId(href: string) {
  const url = tryUrl(href);
  if (
    !url ||
    !MAILCHIMP_HOST.test(url.hostname) ||
    !url.searchParams.has("e")
  ) {
    return href;
  }
  url.searchParams.delete("e");
  return url.toString();
}

function isHttpUrl(value: string) {
  const url = tryUrl(value);
  return url?.protocol === "https:" || url?.protocol === "http:";
}

/**
 * Cleans a page (see the top of this file). `assets` maps each image path the
 * page uses, as it's written there (e.g. "/tQ8nyIEq1RTZONdYgqVaN"), to the
 * archive's copy of the image, by id.
 */
export function cleanNewsletter(
  source: string,
  assets: ReadonlyMap<string, string>,
): CleanedNewsletter {
  const document = parse(source);

  // What the page says about itself, read before the archive bar (which
  // holds most of it) is removed.
  const hrefs = [...elements(document)]
    .map((element) => getAttribute(element, "href"))
    .filter((href): href is string => href !== null);
  const campaign_id = findCampaignId(hrefs);
  // The archive bar's "Campaign URL" box.
  const url_box = findElement(
    document,
    (e) => getAttribute(e, "id") === "clipboardSource",
  );
  const short_url = (url_box && getAttribute(url_box, "value")) ?? "";
  const title_element = findElement(document, (e) => e.tagName === "title");
  const og_title = findElement(
    document,
    (e) => e.tagName === "meta" && getAttribute(e, "property") === "og:title",
  );
  const title =
    tidy(title_element ? textOf(title_element) : "") ||
    tidy(og_title ? (getAttribute(og_title, "content") ?? "") : "") ||
    null;

  const asset_ids = new Set<string>();
  const missing = new Set<string>();
  let has_fonts = false;

  /** The archive's copy of an image the page points to, or null. */
  const archived = (value: string) => {
    const path = value.trim();
    if (DATA_IMAGE.test(path)) return path;
    const id =
      path.startsWith("/") && !path.startsWith("//")
        ? assets.get(path)
        : undefined;
    if (id) {
      asset_ids.add(id);
      return newsletterAssetPath(id);
    }
    missing.add(path);
    return null;
  };

  const clean = (parent: ParentNode) => {
    for (const node of [...parent.childNodes]) {
      if (node.nodeName === "#comment") {
        defaultTreeAdapter.detachNode(node);
        continue;
      }
      if (!isElement(node)) continue;
      const tag = node.tagName;

      if (
        DROPPED_ELEMENTS.has(tag) ||
        tag === "title" ||
        getAttribute(node, "id") === "awesomewrap"
      ) {
        defaultTreeAdapter.detachNode(node);
        continue;
      }

      if (tag === "link") {
        const href = getAttribute(node, "href") ?? "";
        const is_fonts =
          (getAttribute(node, "rel") ?? "").toLowerCase() === "stylesheet" &&
          tryUrl(href)?.hostname === "fonts.googleapis.com";
        if (is_fonts && !has_fonts) {
          has_fonts = true;
          node.attrs = [
            { name: "rel", value: "stylesheet" },
            { name: "href", value: NEWSLETTER_FONTS_PATH },
          ];
        } else {
          defaultTreeAdapter.detachNode(node);
        }
        continue;
      }

      if (tag === "meta") {
        const name = (getAttribute(node, "name") ?? "").toLowerCase();
        const property = getAttribute(node, "property") ?? "";
        const http_equiv = getAttribute(node, "http-equiv");
        // The page is served with its own referrer policy and viewport (one
        // that lets readers zoom), and nothing refreshes or sets cookies.
        if (
          http_equiv !== null ||
          name === "referrer" ||
          name === "viewport" ||
          property.startsWith("fb:")
        ) {
          defaultTreeAdapter.detachNode(node);
        }
        continue;
      }

      for (const attr of [...node.attrs]) {
        const name = attr.name.toLowerCase();
        if (name.startsWith("on") || DROPPED_ATTRIBUTES.has(name)) {
          removeAttribute(node, attr.name);
        } else if (
          URL_ATTRIBUTES.has(name) &&
          isScriptOrDataUrl(attr.value) &&
          !(tag === "img" && name === "src" && DATA_IMAGE.test(attr.value))
        ) {
          removeAttribute(node, attr.name);
        }
      }

      if (tag === "a" || tag === "area") {
        const href = getAttribute(node, "href");
        if (href && isHttpUrl(href)) {
          setAttribute(node, "href", withoutSubscriberId(href));
        }
      }
      if (tag === "img") {
        const src = getAttribute(node, "src");
        if (src !== null) {
          const copy = archived(src);
          if (copy) setAttribute(node, "src", copy);
          else removeAttribute(node, "src");
        }
      }
      const background = getAttribute(node, "background");
      if (background !== null) {
        const copy = archived(background);
        if (copy) setAttribute(node, "background", copy);
        else removeAttribute(node, "background");
      }

      clean(node);
    }
  };
  clean(document);

  const head = findElement(document, (e) => e.tagName === "head");
  if (head) {
    const viewport = defaultTreeAdapter.createElement(
      "meta",
      head.namespaceURI,
      [
        { name: "name", value: "viewport" },
        { name: "content", value: "width=device-width, initial-scale=1" },
      ],
    );
    const title = defaultTreeAdapter.createCommentNode("dqc-title");
    const first = head.childNodes[0];
    for (const node of [viewport, title]) {
      if (first) defaultTreeAdapter.insertBefore(head, node, first);
      else defaultTreeAdapter.appendChild(head, node);
    }
  }
  const body = findElement(document, (e) => e.tagName === "body");
  if (body) {
    const marker = defaultTreeAdapter.createCommentNode("dqc-archive-bar");
    const first = body.childNodes[0];
    if (first) defaultTreeAdapter.insertBefore(body, marker, first);
    else defaultTreeAdapter.appendChild(body, marker);
  }

  return {
    html: serialize(document),
    title,
    campaignId: campaign_id,
    mailchimpUrl: isHttpUrl(short_url) ? withoutSubscriberId(short_url) : null,
    assetIds: [...asset_ids],
    missingImages: [...missing],
  };
}
