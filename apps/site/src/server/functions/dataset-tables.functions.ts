import { ensure_auth_middleware } from "@dqc/auth/middleware";
import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import * as z from "zod";
import {
  datasetTableBlockSchema,
  pagePathSchema,
  readPageBlocks,
} from "@/lib/pages";
import { describeProblem, loadDatasetTable } from "@/server/data-api.server";
import { pages_middleware } from "@/server/middleware/pages.middleware";

// A Table block's first page loads with its page (see loadPageData); these
// load the others.

const pageNumber = z.number().int().min(1).max(100_000);

// <-- Public -->

/**
 * A page of a Table block on a published page. Only what a published block
 * shows can be read this way, so the site's key can't be used to read
 * anything else.
 */
export const getDatasetTablePage = createServerFn({ method: "GET" })
  .middleware([pages_middleware])
  .validator(
    z.object({
      path: pagePathSchema.shape.path,
      block_id: z.string().min(1).max(64),
      page: pageNumber,
    }),
  )
  .handler(async ({ context, data }) => {
    const row = await context.pages.getPublishedPage(data.path);
    const block = readPageBlocks(row?.content).find(
      ({ id }) => id === data.block_id,
    );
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
  .middleware([ensure_auth_middleware])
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
