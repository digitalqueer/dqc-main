import { ensure_admin_middleware } from "@dqc/auth/middleware";
import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import { readBlocks } from "@/lib/pages";
import {
  projectIdSchema,
  projectInputSchema,
  projectListLimitSchema,
  projectPageContentSchema,
  projectReorderSchema,
  projectSlugSchema,
} from "@/lib/projects";
import { hasRichTextContent, toPublishStatus } from "@/lib/rich-text";
import type { ProjectPage } from "@/server/database/schema.server";
import { media_middleware } from "@/server/middleware/media.middleware";
import { projects_middleware } from "@/server/middleware/projects.middleware";
import { team_middleware } from "@/server/middleware/team.middleware";
import { loadPageData } from "@/server/page-data.server";

/**
 * A project page's publish status. Its write-up and blocks are saved and
 * published together, so they're compared together; a page saved before it
 * had blocks has none.
 */
function toProjectPageStatus(page: ProjectPage | null) {
  return toPublishStatus(
    page && {
      ...page,
      draftContent: page.draftContent && [
        page.draftContent,
        page.draftBlocks ?? [],
      ],
      publishedContent: page.publishedContent && [
        page.publishedContent,
        page.publishedBlocks ?? [],
      ],
    },
  );
}

// <-- Public -->

/** /projects: every project, flagged with whether it has a page to read. */
export const listPublicProjects = createServerFn({ method: "GET" })
  .middleware([projects_middleware])
  .handler(({ context }) => context.projects.listProjectsWithPageStatus());

/** The first few active projects, e.g. for the home page. */
export const listActiveProjects = createServerFn({ method: "GET" })
  .middleware([projects_middleware])
  .validator(projectListLimitSchema)
  .handler(({ context, data }) =>
    context.projects.listActiveProjects(data.limit),
  );

/**
 * /projects/{slug}: the project, its published page (the write-up and its
 * blocks), and what they show (images, tables, ...). A project without a
 * published page has no page to show (the Projects list doesn't link to it).
 */
export const getPublishedProjectPage = createServerFn({ method: "GET" })
  .middleware([projects_middleware, team_middleware, media_middleware])
  .validator(projectSlugSchema)
  .handler(async ({ context, data }) => {
    const [project, page] = await Promise.all([
      context.projects.getProject(data.slug),
      context.projects.getProjectPage(data.slug),
    ]);
    if (!project || !page?.publishedContent || !page.publishedAt) {
      throw notFound();
    }
    const blocks = readBlocks(page.publishedBlocks);
    return {
      project,
      content: page.publishedContent,
      blocks,
      publishedAt: page.publishedAt,
      data: await loadPageData(context, blocks, {
        documents: [page.publishedContent],
      }),
    };
  });

// <-- Admin -->

export const listProjects = createServerFn({ method: "GET" })
  .middleware([ensure_admin_middleware, projects_middleware])
  .handler(({ context }) => context.projects.listProjectsWithPageStatus());

export const createProject = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, projects_middleware])
  .validator(projectInputSchema)
  .handler(async ({ context, data }) => {
    if (await context.projects.getProject(data.id)) {
      setResponseStatus(409);
      throw new Error(
        `Another project already uses the slug "${data.id}". Pick a different one.`,
      );
    }
    return await context.projects.createProject(data);
  });

export const updateProject = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, projects_middleware])
  .validator(projectInputSchema)
  .handler(async ({ context, data }) => {
    const project = await context.projects.updateProject(data);
    if (!project) throw notFound();
    return project;
  });

export const deleteProject = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, projects_middleware])
  .validator(projectIdSchema)
  .handler(async ({ context, data }) => {
    const project = await context.projects.deleteProject(data.id);
    if (!project) throw notFound();
    return project;
  });

export const reorderProjects = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, projects_middleware])
  .validator(projectReorderSchema)
  .handler(async ({ context, data }) => {
    await context.projects.reorderProjects(data.status === "active", data.ids);
    return { success: true as const };
  });

/**
 * Editor: the project, its page's saved draft (the write-up and its blocks),
 * publish status, and the data the preview needs for any block.
 */
export const getProjectPageEditor = createServerFn({ method: "GET" })
  .middleware([
    ensure_admin_middleware,
    projects_middleware,
    team_middleware,
    media_middleware,
  ])
  .validator(projectIdSchema)
  .handler(async ({ context, data }) => {
    const [project, page] = await Promise.all([
      context.projects.getProject(data.id),
      context.projects.getProjectPage(data.id),
    ]);
    if (!project) throw notFound();
    const blocks = readBlocks(page?.draftBlocks);
    return {
      project,
      content: page?.draftContent ?? null,
      blocks,
      status: toProjectPageStatus(page),
      preview_data: await loadPageData(context, blocks, {
        for_any_block: true,
      }),
    };
  });

export const saveProjectPageDraft = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, projects_middleware])
  .validator(projectPageContentSchema)
  .handler(async ({ context, data }) => {
    if (!(await context.projects.getProject(data.id))) throw notFound();
    const page = await context.projects.saveProjectPageDraft(
      data.id,
      data.content,
      data.blocks,
    );
    return toProjectPageStatus(page);
  });

export const publishProjectPage = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, projects_middleware])
  .validator(projectPageContentSchema)
  .handler(async ({ context, data }) => {
    if (!hasRichTextContent(data.content) && data.blocks.length === 0) {
      setResponseStatus(400);
      throw new Error("Write something or add a block before publishing.");
    }
    if (!(await context.projects.getProject(data.id))) throw notFound();
    const page = await context.projects.publishProjectPage(
      data.id,
      data.content,
      data.blocks,
    );
    return toProjectPageStatus(page);
  });

export const unpublishProjectPage = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, projects_middleware])
  .validator(projectIdSchema)
  .handler(async ({ context, data }) => {
    const page = await context.projects.unpublishProjectPage(data.id);
    if (!page) throw notFound();
    return toProjectPageStatus(page);
  });
