// Server-only: what a page's blocks need besides their own fields (see
// PageData in lib/pages.ts), loaded with the page so it renders in one go.
import { type PageBlock, type PageData, PROJECT_LIST_MAX } from "../lib/pages";
import type { RichTextDocument } from "../lib/rich-text";
import { loadPageDatasets } from "./data-api.server";
import { getServerEnv } from "./env.server";
import { resolveRichTextMedia } from "./media/rich-text-media.server";
import type { MediaRepository } from "./repositories/media.repository.server";
import type { ProjectsRepository } from "./repositories/projects.repository.server";
import type { TeamRepository } from "./repositories/team.repository.server";
import { missingTurnstileConfig } from "./turnstile.server";

interface PageDataSources {
  team: TeamRepository;
  projects: ProjectsRepository;
  media: MediaRepository;
}

/**
 * The data for `blocks`, each part loaded only when a block shows it: the
 * published team for a team list, the first active projects for a projects
 * block (as many as the longest one lists), the Turnstile key for a contact
 * button, every image the page shows (its text blocks' and the bios'), in one
 * lookup, and the first page of each table, from the data platform. With
 * `for_any_block`, it's loaded for every block type, at the most a block can
 * show, for the editor's preview of blocks that haven't been added yet; for
 * tables, that's the list of datasets, for their fields. `documents` are other
 * text the page shows (a project's write-up), whose images are looked up with
 * the blocks'.
 */
export async function loadPageData(
  sources: PageDataSources,
  blocks: readonly PageBlock[],
  {
    for_any_block = false,
    documents = [],
  }: { for_any_block?: boolean; documents?: readonly RichTextDocument[] } = {},
): Promise<PageData> {
  const of_type = <T extends PageBlock["type"]>(type: T) =>
    blocks.filter(
      (block): block is Extract<PageBlock, { type: T }> => block.type === type,
    );

  const has_team = for_any_block || of_type("team_list").length > 0;
  const project_limit = for_any_block
    ? PROJECT_LIST_MAX
    : Math.max(0, ...of_type("project_list").map((block) => block.limit));
  const has_contact =
    for_any_block ||
    of_type("actions").some((block) =>
      block.actions.some((action) => action.kind === "contact"),
    );

  const [team_rows, project_rows, datasets] = await Promise.all([
    has_team ? sources.team.listPublishedTeamMembers() : [],
    project_limit > 0 ? sources.projects.listActiveProjects(project_limit) : [],
    loadPageDatasets(of_type("dataset_table"), { for_editor: for_any_block }),
  ]);
  // The query only returns published bios; this narrows the type.
  const team = team_rows.flatMap(({ bio, ...member }) =>
    bio ? [{ ...member, bio }] : [],
  );
  const projects = project_rows.map(({ id, name, hasPublishedPage }) => ({
    id,
    name,
    hasPublishedPage,
  }));
  // The site key is public. It's read when the server runs (not built into the
  // client), so the image can be built without any of the site's settings;
  // without Turnstile set up it's null and the form says it's off.
  const turnstile_site_key =
    has_contact && missingTurnstileConfig().length === 0
      ? getServerEnv().turnstile.siteKey
      : null;

  const media = await resolveRichTextMedia(sources.media, [
    ...documents,
    ...of_type("rich_text").map((block) => block.content),
    ...team.map((member) => member.bio),
  ]);
  return { team, projects, contact: { turnstile_site_key }, media, datasets };
}
