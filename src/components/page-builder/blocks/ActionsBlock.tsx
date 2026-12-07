import { SendIcon } from "lucide-react";
import { Fragment } from "react";
import Dialog from "@/components/_ui/Dialog";
import ContactDialog from "@/components/dialogs/ContactDialog";
import type { PageBlockOf, PageData } from "@/lib/pages";
import { BlockLink } from "./BlockLink";

/** A row of buttons: links to other pages, or one that opens the contact form. */
export function ActionsBlock({
  block,
  data,
}: {
  block: PageBlockOf<"actions">;
  data: PageData;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {block.actions.map((action, index) => (
        // Buttons have no ids of their own; the order is what identifies them.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above
        <Fragment key={index}>
          {action.kind === "contact" ? (
            <ContactDialog turnstileSiteKey={data.contact.turnstile_site_key}>
              <Dialog.Action command="show-modal" className="text-white">
                <SendIcon strokeWidth={1.5} size={16} />
                <span>{action.label.trim()}</span>
              </Dialog.Action>
            </ContactDialog>
          ) : (
            <BlockLink url={action.url} className="no-underline">
              {action.label.trim()}
            </BlockLink>
          )}
        </Fragment>
      ))}
    </div>
  );
}
