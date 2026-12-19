import { ensure_admin_middleware } from "@dqc/auth/middleware";
import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import * as z from "zod";
import {
  datasetTableBlockSchema,
  pagePathSchema,
  readBlocks,
  readPageBlocks,
} from "@/lib/pages";
import { projectSlugFromPath } from "@/lib/projects";
import { describeProblem, loadDatasetTable } from "@/server/data-api.server";
import { pages_middleware } from "@/server/middleware/pages.middleware";
import { projects_middleware } from "@/server/middleware/projects.middleware";
import type { PagesRepository } from "@/server/repositories/pages.repository.server";
import type { ProjectsRepository } from "@/server/repositories/projects.repository.server";

// A Table block's first page loads with its page (see loadPageData); these
// load the others.

const pageNumber = z.number().int().min(1).max(100_000);

/**
 * The published blocks at `path`: a project's page's (/projects/{slug},
 * below its write-up) or a page's. None while it's unpublished.
 */
async function findPublishedBlocks(
  sources: { pages: PagesRepository; projects: ProjectsRepository },
  path: string,
) {
  const project_slug = projectSlugFromPath(path);
  if (project_slug) {
    const page = await sources.projects.getProjectPage(project_slug);
    return page?.publishedContent ? readBlocks(page.publishedBlocks) : [];
  }
  const row = await sources.pages.getPublishedPage(path);
  return readPageBlocks(row?.content);
}

// <-- Public -->

/**
 * A page of a Table block on a published page (or a project's). Only what a
 * published block shows can be read this way, so the site's key can't be
 * used to read anything else.
 */
export const getDatasetTablePage = createServerFn({ method: "GET" })
  .middleware([pages_middleware, projects_middleware])
  .validator(
    z.object({
      path: pagePathSchema.shape.path,
      block_id: z.string().min(1).max(64),
      page: pageNumber,
    }),
  )
  .handler(async ({ context, data }) => {
    const blocks = await findPublishedBlocks(context, data.path);
    const block = blocks.find(({ id }) => id === data.block_id);
    if (block?.type !== "dataset_table") throw notFound();
    try {
      return await loadDatasetTable(block, data.page);
    } catch {
      setResponseStatus(503);
      throw new Error("The table couldn't load. Try again in a minute.");
    }
  });

// <-- Admin -->

/** A page of a Table block as it's being edited, for the editor's preview. */
export const previewDatasetTable = createServerFn({ method: "GET" })
  .middleware([ensure_admin_middleware])
  .validator(
    datasetTableBlockSchema
      .pick({ dataset: true, columns: true, pageSize: true })
      .extend({ page: pageNumber }),
  )
  .handler(async ({ data }) => {
    try {
      return await loadDatasetTable(data, data.page);
    } catch (error) {
      setResponseStatus(503);
      throw new Error(describeProblem(error));
    }
  });
