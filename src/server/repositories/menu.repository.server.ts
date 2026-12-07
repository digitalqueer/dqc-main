import { asc, eq, isNotNull, or } from "drizzle-orm";
import { type MenuLink, toLinkIcon } from "../../lib/menu";
import type { AppDatabase } from "../database/index.server";
import { menuItem, page } from "../database/schema.server";

/** An item as it's saved: a page's id or a URL, never both. */
export interface MenuItemRecord {
  pageId: string | null;
  url: string | null;
  label: string | null;
  icon: string;
}

export class MenuRepository {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  /** Every item, in order, as it's saved (for the admin form). */
  public listMenuItems() {
    return this.db
      .select({
        pageId: menuItem.pageId,
        url: menuItem.url,
        label: menuItem.label,
        icon: menuItem.icon,
      })
      .from(menuItem)
      .orderBy(asc(menuItem.sortOrder));
  }

  /**
   * The menu as visitors see it, in order: other links, and pages once
   * they're published, at their current path, with their title unless the
   * item has a label of its own.
   */
  public async listPublishedMenu(): Promise<MenuLink[]> {
    const rows = await this.db
      .select({
        url: menuItem.url,
        label: menuItem.label,
        icon: menuItem.icon,
        pagePath: page.path,
        pageTitle: page.title,
      })
      .from(menuItem)
      .leftJoin(page, eq(menuItem.pageId, page.id))
      .where(or(isNotNull(menuItem.url), isNotNull(page.publishedContent)))
      .orderBy(asc(menuItem.sortOrder));
    return rows.flatMap(({ url, label, icon, pagePath, pageTitle }) => {
      const href = url ?? pagePath;
      const text = label ?? pageTitle;
      return href && text
        ? [{ href, label: text, icon: toLinkIcon(icon) }]
        : [];
    });
  }

  /** Replaces the whole menu with `items`, in their order. */
  public async replaceMenu(items: MenuItemRecord[]) {
    await this.db.transaction(async (tx) => {
      await tx.delete(menuItem);
      if (items.length > 0) {
        await tx
          .insert(menuItem)
          .values(items.map((item, index) => ({ ...item, sortOrder: index })));
      }
    });
  }
}
