import Definition from "@/components/_ui/Definition";
import type { PageBlockOf } from "@/lib/pages";
import { BlockLink } from "./BlockLink";

export function DefinitionBlock({
  block,
}: {
  block: PageBlockOf<"definition">;
}) {
  const link_label = block.linkLabel.trim();
  return (
    <Definition
      word={block.word.trim()}
      pronunciation={block.pronunciation.trim()}
      partOfSpeech={block.partOfSpeech.trim()}
      definition={block.definition.trim()}
      link={
        link_label &&
        block.linkUrl.trim() && (
          <BlockLink url={block.linkUrl}>{link_label}</BlockLink>
        )
      }
    />
  );
}
