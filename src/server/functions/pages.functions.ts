import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import {
  isFixedPagePath,
  newPageSchema,
  pageContentInputSchema,
  pageDetailsUpdateSchema,
  pageIdSchema,
  pagePathForSlug,
  pagePathSchema,
  readPageBlocks,
} from "@/lib/pages";
import { toPublishStatus } from "@/lib/rich-text";
import { ensure_auth_middleware } from "@/server/middleware/auth.middleware";
import { media_middleware } from "@/server/middleware/media.middleware";
import { pages_middleware } from "@/server/middleware/pages.middleware";
import { projects_middleware } from "@/server/middleware/projects.middleware";
import { team_middleware } from "@/server/middleware/team.middleware";
import { loadPageData } from "@/server/page-data.server";
import type { PagesRepository } from "@/server/repositories/pages.repository.server";
import { isServedBySlugRoute } from "@/server/routes.server";

// <-- Public -->

/**
 * A page a route serves (e.g. /about): its details, its published blocks,
 * and the data they show. Not found while it's unpublished.
 */
export const getPublishedPage = createServerFn({ method: "GET" })
  .middleware([
    pages_middleware,
    team_middleware,
    projects_middleware,
    media_middleware,
  ])
  .validator(pagePathSchema)
  .handler(async ({ context, data }) => {
    const row = await context.pages.getPublishedPage(data.path);
    if (!row) throw notFound();
    const { content, ...page } = row;
    const blocks = readPageBlocks(content);
    return { page, blocks, data: await loadPageData(context, blocks) };
  });

// <-- Admin -->

/**
 * Answers 409 unless a page can move to `path`: no other page is there, and
 * no other part of the site uses it (checked against the router, so routes
 * added later count too). `id` is the page that's moving, if it exists.
 */
async function ensurePathIsFree(
  pages: PagesRepository,
  path: string,
  id?: string,
) {
  const owner = await pages.findPageIdByPath(path);
  if (owner && owner !== id) {
    setResponseStatus(409);
    throw new Error(
      `Another page is already at ${path}. Pick a different slug.`,
    );
  }
  if (!owner && !(await isServedBySlugRoute(path))) {
    setResponseStatus(409);
    throw new Error(
      `The site already uses ${path} for something else. Pick a different slug.`,
    );
  }
}

/** Answers 400 for a page with a route of its own, which is always there. */
function ensureNotFixed(path: string, action: string) {
  if (!isFixedPagePath(path)) return;
  setResponseStatus(400);
  throw new Error(`The site needs this page, so it can't be ${action}.`);
}

/** Every page, by path, with its publish status (not its blocks). */
export const listPages = createServerFn({ method: "GET" })
  .middleware([ensure_auth_middleware, pages_middleware])
  .handler(async ({ context }) => {
    const rows = await context.pages.listPages();
    return rows.map(
      ({ id, path, title, description, shareTitle, ...status }) => ({
        id,
        path,
        title,
        description,
        shareTitle,
        isFixed: isFixedPagePath(path),
        status,
      }),
    );
  });

/** A new, empty page at /{slug}. It's a draft until it's published. */
export const createPage = createServerFn({ method: "POST" })
  .middleware([ensure_auth_middleware, pages_middleware])
  .validator(newPageSchema)
  .handler(async ({ context, data }) => {
    const path = pagePathForSlug(data.slug);
    await ensurePathIsFree(context.pages, path);
    return await context.pages.createPage({ path, title: data.title });
  });

/** Deletes a page (not / or /about), and its menu items with it. */
export const deletePage = createServerFn({ method: "POST" })
  .middleware([ensure_auth_middleware, pages_middleware])
  .validator(pageIdSchema)
  .handler(async ({ context, data }) => {
    const current = await context.pages.getPage(data.id);
    if (!current) throw notFound();
    ensureNotFixed(current.path, "deleted");
    const page = await context.pages.deletePage(data.id);
    if (!page) throw notFound();
    return page;
  });

/**
 * Editor: the page, its saved draft (or what's published, before the first
 * draft), its publish status, and the data the preview needs for any block.
 */
export const getPageEditor = createServerFn({ method: "GET" })
  .middleware([
    ensure_auth_middleware,
    pages_middleware,
    team_middleware,
    projects_middleware,
    media_middleware,
  ])
  .validator(pageIdSchema)
  .handler(async ({ context, data }) => {
    const row = await context.pages.getPage(data.id);
    if (!row) throw notFound();
    const blocks = readPageBlocks(row.draftContent ?? row.publishedContent);
    return {
      page: {
        id: row.id,
        path: row.path,
        title: row.title,
        description: row.description,
        shareTitle: row.shareTitle,
        isFixed: isFixedPagePath(row.path),
      },
      blocks,
      status: toPublishStatus(row),
      preview_data: await loadPageData(context, blocks, {
        for_any_block: true,
      }),
    };
  });

export const updatePageDetails = createServerFn({ method: "POST" })
  .middleware([ensure_auth_middleware, pages_middleware])
  .validator(pageDetailsUpdateSchema)
  .handler(async ({ context, data: { id, slug, ...details } }) => {
    const current = await context.pages.getPage(id);
    if (!current) throw notFound();
    const path = slug === undefined ? current.path : pagePathForSlug(slug);
    if (path !== current.path) {
      ensureNotFixed(current.path, "moved");
      await ensurePathIsFree(context.pages, path, id);
    }
    const page = await context.pages.updatePageDetails(id, {
      ...details,
      path,
    });
    if (!page) throw notFound();
    return page;
  });

export const savePageDraft = createServerFn({ method: "POST" })
  .middleware([ensure_auth_middleware, pages_middleware])
  .validator(pageContentInputSchema)
  .handler(async ({ context, data }) => {
    const status = await context.pages.savePageDraft(data.id, data.content);
    if (!status) throw notFound();
    return status;
  });

export const publishPage = createServerFn({ method: "POST" })
  .middleware([ensure_auth_middleware, pages_middleware])
  .validator(pageContentInputSchema)
  .handler(async ({ context, data }) => {
    if (data.content.blocks.length === 0) {
      setResponseStatus(400);
      throw new Error("Add a block before publishing.");
    }
    const status = await context.pages.publishPage(data.id, data.content);
    if (!status) throw notFound();
    return status;
  });

/** Takes a page (not / or /about) off the site. Its draft is kept. */
export const unpublishPage = createServerFn({ method: "POST" })
  .middleware([ensure_auth_middleware, pages_middleware])
  .validator(pageIdSchema)
  .handler(async ({ context, data }) => {
    const current = await context.pages.getPage(data.id);
    if (!current) throw notFound();
    ensureNotFixed(current.path, "unpublished");
    const status = await context.pages.unpublishPage(data.id);
    if (!status) throw notFound();
    return status;
  });
