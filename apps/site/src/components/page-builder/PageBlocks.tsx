// A page's blocks as the public sees them (and as the editor previews them).
// Rendered inside <Prose>. Public pages import this, so nothing here may load
// the editor (Lexical) or admin code; the editor's side of each block is in
// ./fields.
import { RichTextRenderer } from "@/components/rich-text/RichTextRenderer";
import type { PageBlock, PageData } from "@/lib/pages";
import type { RichTextDocument } from "@/lib/rich-text";
import { ActionsBlock } from "./blocks/ActionsBlock";
import { DatasetTableBlock } from "./blocks/DatasetTableBlock";
import { DefinitionBlock } from "./blocks/DefinitionBlock";
import { LinkRibbonBlock } from "./blocks/LinkRibbonBlock";
import { ProjectListBlock } from "./blocks/ProjectListBlock";
import { TeamListBlock } from "./blocks/TeamListBlock";

interface PageBlocksProps {
  /**
   * The page's title. It's the page's h2, for screen readers only, unless an
   * intro block opens the page: the intro is its h2 then.
   */
  title: string;
  /** A project's write-up: text that opens the page, above its blocks. */
  write_up?: RichTextDocument;
  blocks: readonly PageBlock[];
  data: PageData;
  /**
   * The published page's path, which its tables load their other pages by.
   * Leave it out in the editor's preview, whose tables load as edited.
   */
  path?: string;
}

export function PageBlocks({
  title,
  write_up,
  blocks,
  data,
  path,
}: PageBlocksProps) {
  const opens_with_intro = !write_up && blocks[0]?.type === "lede";
  return (
    <>
      {!opens_with_intro && <h2 className="sr-only">{title}</h2>}
      {write_up && (
        // It opens the page, so like <Prose>'s first child, its own first
        // child has no top margin.
        <RichTextRenderer
          document={write_up}
          media={data.media}
          className="rich-text [&>:first-child]:mt-0"
        />
      )}
      {blocks.map((block) => (
        <PageBlockView key={block.id} block={block} data={data} path={path} />
      ))}
    </>
  );
}

function PageBlockView({
  block,
  data,
  path,
}: {
  block: PageBlock;
  data: PageData;
  path: string | undefined;
}) {
  switch (block.type) {
    case "lede":
      return <h2 className="font-normal! normal-case!">{block.text.trim()}</h2>;
    case "definition":
      return <DefinitionBlock block={block} />;
    case "rich_text":
      // Already inside <Prose>; `rich-text` adds the rules in styles.css.
      return (
        <RichTextRenderer
          document={block.content}
          media={data.media}
          className="rich-text"
        />
      );
    case "link_ribbon":
      return <LinkRibbonBlock block={block} />;
    case "actions":
      return <ActionsBlock block={block} data={data} />;
    case "project_list":
      return <ProjectListBlock block={block} data={data} />;
    case "team_list":
      return <TeamListBlock block={block} data={data} />;
    case "dataset_table":
      return <DatasetTableBlock block={block} data={data} path={path} />;
  }
}
