import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import {
  MENU_OTHER_LINK,
  type MenuItemInput,
  type MenuPageOption,
  menuSchema,
  toLinkIcon,
} from "@/lib/menu";
import { ensure_auth_middleware } from "@/server/middleware/auth.middleware";
import { menu_middleware } from "@/server/middleware/menu.middleware";
import { pages_middleware } from "@/server/middleware/pages.middleware";

// <-- Public -->

/** The header's menu: other links, and published pages, in order. */
export const getMenu = createServerFn({ method: "GET" })
  .middleware([menu_middleware])
  .handler(({ context }) => context.menu.listPublishedMenu());

// <-- Admin -->

/** The menu form: every item as it's saved, and the pages it can link to. */
export const getMenuEditor = createServerFn({ method: "GET" })
  .middleware([ensure_auth_middleware, menu_middleware, pages_middleware])
  .handler(async ({ context }) => {
    const [rows, pages] = await Promise.all([
      context.menu.listMenuItems(),
      context.pages.listPages(),
    ]);
    const items: MenuItemInput[] = rows.map((row) => ({
      links_to: row.pageId ?? MENU_OTHER_LINK,
      label: row.label ?? "",
      url: row.url ?? "",
      icon: toLinkIcon(row.icon),
    }));
    const page_options: MenuPageOption[] = pages.map((page) => ({
      id: page.id,
      title: page.title,
      path: page.path,
      isPublished: page.isPublished,
    }));
    return { items, pages: page_options };
  });

/** Replaces the menu. Labels and links are stored trimmed; blank is null. */
export const saveMenu = createServerFn({ method: "POST" })
  .middleware([ensure_auth_middleware, menu_middleware, pages_middleware])
  .validator(menuSchema)
  .handler(async ({ context, data }) => {
    const page_ids = new Set(await context.pages.listPageIds());
    const records = data.items.map((item) => {
      const is_page = item.links_to !== MENU_OTHER_LINK;
      return {
        pageId: is_page ? item.links_to : null,
        url: is_page ? null : item.url.trim(),
        label: item.label.trim() || null,
        icon: item.icon,
      };
    });
    if (records.some(({ pageId }) => pageId && !page_ids.has(pageId))) {
      setResponseStatus(400);
      throw new Error(
        "A page in the menu no longer exists. Reload the page and try again.",
      );
    }
    await context.menu.replaceMenu(records);
    return { name: "the menu" };
  });
