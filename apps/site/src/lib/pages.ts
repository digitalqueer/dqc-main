// Client-safe module: the blocks a page is built from, plus the schemas
// shared by the page server functions, the admin page editor and the public
// renderer. Nothing here may touch server-only APIs. Keep imports relative:
// drizzle-kit loads the database schema, which imports from here.
import { datasetIdSchema } from "@dqc/data-contract";
import { v7 as uuidv7 } from "uuid";
import * as z from "zod";
import {
  DATASET_TABLE_PAGE_SIZES,
  type DatasetTableSettings,
  type PageDatasets,
} from "./dataset-tables";
import {
  isSafeUrl,
  type RichTextDocument,
  type RichTextMediaMap,
  richTextDocumentSchema,
  toPlainText,
} from "./rich-text";
import { identifierSchema, optionalText, requiredText } from "./validation";

/** The pages with routes of their own. Their rows are made by a migration (pages_seed). */
export const HOME_PAGE_PATH = "/";
export const ABOUT_PAGE_PATH = "/about";

/**
 * The routes of their own that are built from a page, by route id, with that
 * page's path. These pages are always there: they can't be deleted, moved or
 * unpublished, since their route would 404.
 */
export const PAGE_ROUTES: Readonly<Record<string, string>> = {
  "/": HOME_PAGE_PATH,
  "/about": ABOUT_PAGE_PATH,
};

/** The route that serves every other page, at /{slug}. */
export const SLUG_PAGE_ROUTE_ID = "/$slug";

/** Whether the page at `path` has a route of its own (see PAGE_ROUTES). */
export const isFixedPagePath = (path: string) =>
  Object.values(PAGE_ROUTES).includes(path);

/**
 * The path of the page a route serves, or undefined for a route that isn't
 * built from a page. Share cards use it to find the page's own card text.
 */
export function pagePathForRoute(
  route_id: string,
  params: Record<string, string | undefined>,
) {
  if (route_id === SLUG_PAGE_ROUTE_ID) {
    return params.slug ? pagePathForSlug(params.slug) : undefined;
  }
  return PAGE_ROUTES[route_id];
}

/**
 * Top-level paths the site already uses, which a page can't take. The server
 * also checks a new page's path against the router, so a route added later
 * is covered even if it's missing here.
 */
export const RESERVED_PAGE_SLUGS: readonly string[] = [
  "about",
  "api",
  "assets",
  "dashboard",
  "login",
  "og",
  "projects",
  "statements",
  "thoughts",
];

/** A page's slug: its path without the leading slash, e.g. "fellowship". */
export const pageSlugSchema = identifierSchema.refine(
  (slug) => !RESERVED_PAGE_SLUGS.includes(slug),
  "The site already uses that address for something else",
);

export const pagePathForSlug = (slug: string) => `/${slug}`;
export const pageSlugFromPath = (path: string) => path.replace(/^\//, "");

/** Whether a route param could be a page's slug (so others 404 without a lookup). */
export const isPageSlug = (value: string) =>
  identifierSchema.safeParse(value).success && value.trim() === value;

export const PAGE_TITLE_MAX_LENGTH = 120;
export const PAGE_DESCRIPTION_MAX_LENGTH = 300;
export const PAGE_SHARE_TITLE_MAX_LENGTH = 120;
export const PAGE_MAX_BLOCKS = 100;
/** Upper bound on a page's stored content, as UTF-8 JSON, rich text included. */
export const PAGE_CONTENT_MAX_BYTES = 1024 * 1024;

// <-- Blocks -->
// A block's text is stored exactly as typed (never trimmed), so what's saved
// matches what the editor shows; the renderer trims it.

const blockText = (message: string, max: number) =>
  z
    .string()
    .max(max, `Keep it under ${max} characters`)
    .refine((value) => value.trim() !== "", message);

const optionalBlockText = (max: number) =>
  z.string().max(max, `Keep it under ${max} characters`);

const blockId = z.string().min(1).max(64);

const blockUrl = (message: string) =>
  z
    .string()
    .max(500, "Keep it under 500 characters")
    .refine((value) => value.trim() !== "" && isSafeUrl(value.trim()), message);

/** The most a projects block can list. */
export const PROJECT_LIST_MAX = 12;

/** A large opening statement. When it opens the page, it's the page's h2. */
export const ledeBlockSchema = z.object({
  id: blockId,
  type: z.literal("lede"),
  text: blockText("Enter the text", 600),
});

/** A word and what it means, e.g. "Queer" at the top of the About page. */
export const definitionBlockSchema = z
  .object({
    id: blockId,
    type: z.literal("definition"),
    word: blockText("Enter the word", 80),
    pronunciation: optionalBlockText(80),
    partOfSpeech: optionalBlockText(40),
    definition: blockText("Enter what it means", 2000),
    /** An optional link under the word, e.g. "Read More" → /about. */
    linkLabel: optionalBlockText(60),
    linkUrl: optionalBlockText(500).refine(
      (value) => value.trim() === "" || isSafeUrl(value.trim()),
      "Enter a path on this site (e.g. /about) or a full URL",
    ),
  })
  .refine(
    (block) =>
      (block.linkLabel.trim() === "") === (block.linkUrl.trim() === ""),
    {
      message: "Add both a label and a link, or neither",
      path: ["linkUrl"],
    },
  );

/** Text written in the rich-text editor: headings, lists, links, images. */
export const richTextBlockSchema = z.object({
  id: blockId,
  type: z.literal("rich_text"),
  content: richTextDocumentSchema,
});

/** The icons a link can have, in a links block or the menu. */
export const LINK_ICONS = [
  "link",
  "file",
  "users",
  "hammer",
  "rss",
  "info",
  "calendar",
  "book",
  "mail",
  "heart",
  "bluesky",
  "kofi",
] as const;
export type LinkIcon = (typeof LINK_ICONS)[number];

export const LINK_ICON_LABELS: Record<LinkIcon, string> = {
  link: "Link",
  file: "Page",
  users: "People",
  hammer: "Hammer (projects)",
  rss: "Feed (posts)",
  info: "Info",
  calendar: "Calendar",
  book: "Book",
  mail: "Mail",
  heart: "Heart (donations)",
  bluesky: "Bluesky",
  kofi: "Ko-fi",
};

/** A row of links with icons, e.g. "Follow Us on Bluesky" and "Support Us on Ko-Fi". */
export const linkRibbonBlockSchema = z.object({
  id: blockId,
  type: z.literal("link_ribbon"),
  links: z
    .array(
      z.object({
        label: blockText("Enter a label", 60),
        url: blockUrl("Enter a path on this site (e.g. /about) or a full URL"),
        icon: z.enum(LINK_ICONS),
      }),
    )
    .min(1, "Add a link")
    .max(6, "At most 6 links"),
});

export const ACTION_KINDS = ["link", "contact"] as const;

export const ACTION_KIND_LABELS: Record<(typeof ACTION_KINDS)[number], string> =
  {
    link: "Link",
    contact: "Open the contact form",
  };

/**
 * A row of buttons: links, or one that opens the contact form. A contact
 * button keeps its `url` (blank) so switching kinds doesn't lose anything.
 */
export const actionsBlockSchema = z.object({
  id: blockId,
  type: z.literal("actions"),
  actions: z
    .array(
      z
        .object({
          kind: z.enum(ACTION_KINDS),
          label: blockText("Enter a label", 60),
          url: optionalBlockText(500),
        })
        .refine(
          (action) =>
            action.kind !== "link" ||
            (action.url.trim() !== "" && isSafeUrl(action.url.trim())),
          {
            message: "Enter a path on this site (e.g. /about) or a full URL",
            path: ["url"],
          },
        ),
    )
    .min(1, "Add a button")
    .max(4, "At most 4 buttons"),
});

/** The first few active projects, in the order set on the admin Projects page. */
export const projectListBlockSchema = z.object({
  id: blockId,
  type: z.literal("project_list"),
  /** Links to /projects, where every project is listed. */
  heading: blockText("Enter a heading", 100),
  limit: z.number().int().min(1).max(PROJECT_LIST_MAX),
});

/** Everyone with a published bio, in the order set on the admin Team page. */
export const teamListBlockSchema = z.object({
  id: blockId,
  type: z.literal("team_list"),
  heading: blockText("Enter a heading", 100),
  /** Lets other pages link to the list, e.g. "our-team" for /about#our-team. */
  anchor: optionalBlockText(60).regex(
    /^[a-z0-9-]*$/,
    "Only lowercase letters, numbers, and dashes",
  ),
});

/**
 * A dataset from DQC's data platform as a table, a page of rows at a time,
 * e.g. the TFP archive's bills. Its rows load with the page.
 */
export const datasetTableBlockSchema = z.object({
  id: blockId,
  type: z.literal("dataset_table"),
  heading: optionalBlockText(100),
  /** The dataset's id, e.g. "tfp-bills". Blank until one is picked. */
  dataset: z
    .string()
    .refine((value) => datasetIdSchema.safeParse(value).success, {
      message: "Pick a dataset",
    }),
  /** Which of its columns to show, by key. Empty shows every column. */
  columns: z.array(z.string().min(1).max(64)).max(50),
  pageSize: z.literal(DATASET_TABLE_PAGE_SIZES),
}) satisfies z.ZodType<DatasetTableSettings>;

export const pageBlockSchema = z.discriminatedUnion("type", [
  ledeBlockSchema,
  definitionBlockSchema,
  richTextBlockSchema,
  linkRibbonBlockSchema,
  actionsBlockSchema,
  projectListBlockSchema,
  teamListBlockSchema,
  datasetTableBlockSchema,
]);
export type PageBlock = z.output<typeof pageBlockSchema>;
export type PageBlockType = PageBlock["type"];
export type PageBlockOf<T extends PageBlockType> = Extract<
  PageBlock,
  { type: T }
>;

/** In the order the editor's "Add block" menu lists them. */
export const PAGE_BLOCK_TYPES = [
  "rich_text",
  "lede",
  "definition",
  "actions",
  "link_ribbon",
  "project_list",
  "team_list",
  "dataset_table",
] as const satisfies readonly PageBlockType[];

export const PAGE_BLOCK_LABELS: Record<PageBlockType, string> = {
  rich_text: "Text",
  lede: "Intro",
  definition: "Definition",
  actions: "Buttons",
  link_ribbon: "Links",
  project_list: "Projects",
  team_list: "Team",
  dataset_table: "Table",
};

/** Shown in the "Add block" menu. */
export const PAGE_BLOCK_DESCRIPTIONS: Record<PageBlockType, string> = {
  rich_text: "Headings, paragraphs, lists, links and images",
  lede: "A large opening statement; the page's heading when it comes first",
  definition: "A word, how it's said, and what it means",
  actions: "Buttons that link to pages, or open the contact form",
  link_ribbon: "A row of links with icons, e.g. social and donation links",
  project_list: "The first few active projects",
  team_list: "Everyone with a published bio",
  dataset_table: "A dataset from DQC's data platform, a page at a time",
};

/** A new, empty block of `type`, as the editor adds it. */
export function newPageBlock(type: PageBlockType): PageBlock {
  const id = uuidv7();
  switch (type) {
    case "lede":
      return { id, type, text: "" };
    case "link_ribbon":
      return { id, type, links: [{ label: "", url: "", icon: "link" }] };
    case "actions":
      return { id, type, actions: [{ kind: "link", label: "", url: "" }] };
    case "project_list":
      return { id, type, heading: "Projects", limit: 3 };
    case "definition":
      return {
        id,
        type,
        word: "",
        pronunciation: "",
        partOfSpeech: "",
        definition: "",
        linkLabel: "",
        linkUrl: "",
      };
    case "rich_text":
      return {
        id,
        type,
        content: { root: { type: "root", children: [] } },
      };
    case "team_list":
      return { id, type, heading: "Our Team", anchor: "our-team" };
    case "dataset_table":
      return { id, type, heading: "", dataset: "", columns: [], pageSize: 25 };
  }
}

/** A one-line reminder of what a block holds, for the editor's block list. */
export function pageBlockSummary(block: PageBlock) {
  const labels = (items: Array<{ label: string }>) =>
    items
      .map(({ label }) => label.trim())
      .filter(Boolean)
      .join(" · ");
  switch (block.type) {
    case "lede":
      return block.text.trim();
    case "link_ribbon":
      return labels(block.links);
    case "actions":
      return labels(block.actions);
    case "project_list":
      return `${block.heading.trim()} (up to ${block.limit})`;
    case "definition":
      return block.word.trim();
    case "rich_text":
      return toPlainText(block.content, 90);
    case "team_list":
      return block.heading.trim();
    case "dataset_table":
      return block.heading.trim() || block.dataset;
  }
}

// <-- Content -->

/** A list of blocks, as a page (or a project's page, below its write-up) saves it. */
export const pageBlocksSchema = z
  .array(pageBlockSchema)
  .max(PAGE_MAX_BLOCKS)
  .refine(
    (blocks) => new Set(blocks.map((block) => block.id)).size === blocks.length,
    "Two blocks have the same id",
  )
  .refine(
    (blocks) => isWithinPageContentLimit(JSON.stringify({ blocks })),
    "This page is too large to save",
  );

/** What a page stores, as its draft and as what's published. */
export const pageContentSchema = z.object({ blocks: pageBlocksSchema });
export type PageContent = z.output<typeof pageContentSchema>;

/** True when serialized page content fits the storage limit. */
export function isWithinPageContentLimit(json: string) {
  return new TextEncoder().encode(json).length <= PAGE_CONTENT_MAX_BYTES;
}

/**
 * The blocks of stored content that are still valid, in order. Stored JSON
 * isn't trusted to match today's schemas (e.g. a block type that's since been
 * removed), so anything that doesn't is left out rather than failing the page.
 */
export function readPageBlocks(
  content: PageContent | null | undefined,
): PageBlock[] {
  return readBlocks(content?.blocks);
}

/** `readPageBlocks` for a stored list of blocks, e.g. a project page's. */
export function readBlocks(blocks: unknown): PageBlock[] {
  if (!Array.isArray(blocks)) return [];
  return blocks.flatMap((block) => {
    const parsed = pageBlockSchema.safeParse(block);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Someone a team list shows. */
export interface PageTeamMember {
  id: string;
  name: string;
  pronouns: string | null;
  bio: RichTextDocument;
}

/** A project a projects block lists. */
export interface PageProject {
  id: string;
  name: string;
  hasPublishedPage: boolean;
}

/**
 * What a page's blocks need besides their own fields, loaded on the server
 * with the page: the published team, the active projects, the contact form's
 * Turnstile key (null while it's off), every image the page shows, and its
 * tables' first pages.
 */
export interface PageData {
  team: PageTeamMember[];
  projects: PageProject[];
  contact: { turnstile_site_key: string | null };
  media: RichTextMediaMap;
  datasets: PageDatasets;
}

// <-- Server function inputs -->

export const pagePathSchema = z.object({ path: z.string().min(1).max(200) });

export const pageIdSchema = z.object({ id: z.uuid() });

/** Whether a route param could be a page id (so bad URLs 404 instead of erroring). */
export const isPageId = (value: string) =>
  pageIdSchema.shape.id.safeParse(value).success;

/** A new page: it starts as an empty, unpublished draft at /{slug}. */
export const newPageSchema = z.object({
  title: requiredText("Enter a title", PAGE_TITLE_MAX_LENGTH),
  slug: pageSlugSchema,
});
export type NewPageInput = z.input<typeof newPageSchema>;

/**
 * A page's details (everything but its blocks), as edited in the admin form.
 * `slug` moves the page; it's left out for a page with a route of its own.
 */
export const pageDetailsSchema = z.object({
  title: requiredText("Enter a title", PAGE_TITLE_MAX_LENGTH),
  description: optionalText(PAGE_DESCRIPTION_MAX_LENGTH),
  shareTitle: optionalText(PAGE_SHARE_TITLE_MAX_LENGTH),
  slug: pageSlugSchema.optional(),
});
/** Form-side shape: a blank description and share title allowed. */
export type PageDetailsInput = z.input<typeof pageDetailsSchema>;

export const pageDetailsUpdateSchema = pageDetailsSchema.extend({
  id: z.uuid(),
});

/** Saving or publishing a page's blocks from the editor. */
export const pageContentInputSchema = z.object({
  id: z.uuid(),
  content: pageContentSchema,
});
