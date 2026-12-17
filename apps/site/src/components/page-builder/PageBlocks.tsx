// A page's blocks as the public sees them (and as the editor previews them).
// Rendered inside <Prose>. Public pages import this, so nothing here may load
// the editor (Lexical) or admin code; the editor's side of each block is in
// ./fields.
import { RichTextRenderer } from "@/components/rich-text/RichTextRenderer";
import type { PageBlock, PageData } from "@/lib/pages";
import { ActionsBlock } from "./blocks/ActionsBlock";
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
  blocks: readonly PageBlock[];
  data: PageData;
}

export function PageBlocks({ title, blocks, data }: PageBlocksProps) {
  return (
    <>
      {blocks[0]?.type !== "lede" && <h2 className="sr-only">{title}</h2>}
      {blocks.map((block) => (
        <PageBlockView key={block.id} block={block} data={data} />
      ))}
    </>
  );
}

function PageBlockView({ block, data }: { block: PageBlock; data: PageData }) {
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
  }
}
