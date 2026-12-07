// Client-safe module: the site's menu (the header's menu button), shared by
// the menu server functions, the admin menu form and the header. Nothing here
// may touch server-only APIs. Keep imports relative: drizzle-kit loads the
// database schema, which imports from here.
import * as z from "zod";
import { LINK_ICONS, type LinkIcon } from "./pages";
import { isSafeUrl } from "./rich-text";

export const MENU_MAX_ITEMS = 8;
export const MENU_LABEL_MAX_LENGTH = 40;

/**
 * The "Links to" choice for a link that isn't a page: a section such as
 * /thoughts, or another site. Any other choice is a page's id.
 */
export const MENU_OTHER_LINK = "link";

/**
 * One item as the admin form edits it. An item that links to a page follows
 * the page: its path, its title (unless the item has a label of its own), and
 * whether it's published. Another link needs a label and a URL.
 */
export const menuItemSchema = z
  .object({
    links_to: z.string().max(64),
    label: z
      .string()
      .max(
        MENU_LABEL_MAX_LENGTH,
        `Keep it under ${MENU_LABEL_MAX_LENGTH} characters`,
      ),
    url: z.string().max(500, "Keep it under 500 characters"),
    icon: z.enum(LINK_ICONS),
  })
  .superRefine((item, context) => {
    if (item.links_to !== MENU_OTHER_LINK) {
      if (!z.uuid().safeParse(item.links_to).success) {
        context.addIssue({
          code: "custom",
          path: ["links_to"],
          message: "Pick a page",
        });
      }
      return;
    }
    if (item.label.trim() === "") {
      context.addIssue({
        code: "custom",
        path: ["label"],
        message: "Enter a label",
      });
    }
    const url = item.url.trim();
    if (url === "" || !isSafeUrl(url)) {
      context.addIssue({
        code: "custom",
        path: ["url"],
        message: "Enter a path on this site (e.g. /thoughts) or a full URL",
      });
    }
  });
export type MenuItemInput = z.input<typeof menuItemSchema>;

/** The whole menu, in order: saving replaces it. */
export const menuSchema = z.object({
  items: z
    .array(menuItemSchema)
    .max(MENU_MAX_ITEMS, `At most ${MENU_MAX_ITEMS} items`),
});
export type MenuInput = z.input<typeof menuSchema>;

/** A new item, as the form adds it: another link, until a page is picked. */
export const newMenuItem = (): MenuItemInput => ({
  links_to: MENU_OTHER_LINK,
  label: "",
  url: "",
  icon: "link",
});

/** An item as the header shows it. */
export interface MenuLink {
  label: string;
  /** A path on this site or a full URL. */
  href: string;
  icon: LinkIcon;
}

/** A page the menu form offers under "Links to". */
export interface MenuPageOption {
  id: string;
  title: string;
  path: string;
  isPublished: boolean;
}

/** A stored icon name, or "link" for one that's no longer offered. */
export const toLinkIcon = (icon: string): LinkIcon =>
  (LINK_ICONS as readonly string[]).includes(icon)
    ? (icon as LinkIcon)
    : "link";
