import { LinkIconGlyph } from "@/components/icons/LinkIconGlyph";
import type { PageBlockOf } from "@/lib/pages";
import { BlockLink } from "./BlockLink";

/**
 * A row of links with icons. `link-ribbon` sets the space above and below it
 * (see styles.css), so a text block right after it starts without its
 * heading's margin.
 */
export function LinkRibbonBlock({
  block,
}: {
  block: PageBlockOf<"link_ribbon">;
}) {
  return (
    <div className="link-ribbon my-5 flex flex-wrap items-center gap-2">
      {block.links.map((link, index) => (
        // Links have no ids of their own; the order is what identifies them.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above
        <BlockLink key={index} url={link.url} className="no-underline">
          <LinkIconGlyph icon={link.icon} className="shrink-0" />
          <span>{link.label.trim()}</span>
        </BlockLink>
      ))}
    </div>
  );
}
