import { Fragment } from "react";
import { RichTextRenderer } from "@/components/rich-text/RichTextRenderer";
import type { PageBlockOf, PageData } from "@/lib/pages";

/**
 * Everyone with a published bio, in the order set on the admin Team page.
 * The heading is an h2 and each name an h3, so each bio's headings start at
 * h4. Nothing shows while no one's bio is published.
 */
export function TeamListBlock({
  block,
  data,
}: {
  block: PageBlockOf<"team_list">;
  data: PageData;
}) {
  if (data.team.length === 0) return null;
  return (
    <>
      <h2 id={block.anchor || undefined}>{block.heading.trim()}</h2>
      {data.team.map((member) => (
        <Fragment key={member.id}>
          <h3>
            {member.name}
            {member.pronouns && (
              <>
                {" "}
                <span className="text-xs">{member.pronouns}</span>
              </>
            )}
          </h3>
          {/* The first paragraph sits right under the name, as `h3 + p` does. */}
          <RichTextRenderer
            document={member.bio}
            media={data.media}
            heading_shift={1}
            className="rich-text [&>:first-child]:mt-0"
          />
        </Fragment>
      ))}
    </>
  );
}
