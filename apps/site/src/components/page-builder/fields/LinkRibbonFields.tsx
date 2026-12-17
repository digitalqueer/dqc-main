import { PlusIcon } from "lucide-react";
import Button from "@/components/_ui/Button";
import {
  LINK_ICON_LABELS,
  LINK_ICONS,
  linkRibbonBlockSchema,
  type PageBlockOf,
} from "@/lib/pages";
import { ListItemControls } from "./ListItemControls";
import type { BlockFieldsProps } from "./types";
import { useBlockForm } from "./useBlockForm";

const MAX_LINKS = 6;

const ICON_OPTIONS = LINK_ICONS.map((value) => ({
  value,
  label: LINK_ICON_LABELS[value],
}));

export function LinkRibbonFields({
  block,
  on_change,
  reveal_errors,
}: BlockFieldsProps<PageBlockOf<"link_ribbon">>) {
  const form = useBlockForm(
    block,
    linkRibbonBlockSchema,
    on_change,
    reveal_errors,
  );

  return (
    <form.AppForm>
      <form.AppField name="links" mode="array">
        {(links) => (
          <div className="flex flex-col gap-4">
            {links.state.value.map((_, index) => (
              <fieldset
                // Links have no ids of their own; the order is what identifies them.
                // biome-ignore lint/suspicious/noArrayIndexKey: see above
                key={index}
                className="flex flex-col gap-2 border-l border-neutral-700 pl-3"
              >
                <legend className="sr-only">Link {index + 1}</legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_12rem]">
                  <form.AppField name={`links[${index}].label`}>
                    {(field) => (
                      <field.TextField
                        label="Label"
                        placeholder="Follow Us on Bluesky"
                        autoComplete="off"
                      />
                    )}
                  </form.AppField>
                  <form.AppField name={`links[${index}].url`}>
                    {(field) => (
                      <field.TextField
                        label="Link"
                        placeholder="https://…"
                        autoComplete="off"
                      />
                    )}
                  </form.AppField>
                  <form.AppField name={`links[${index}].icon`}>
                    {(field) => (
                      <field.SelectField label="Icon" options={ICON_OPTIONS} />
                    )}
                  </form.AppField>
                </div>
                <ListItemControls
                  label={`link ${index + 1}`}
                  index={index}
                  count={links.state.value.length}
                  on_move={(from, to) => links.moveValue(from, to)}
                  on_remove={(at) => links.removeValue(at)}
                />
              </fieldset>
            ))}
            <Button
              className="self-start"
              disabled={links.state.value.length >= MAX_LINKS}
              onClick={() =>
                links.pushValue({ label: "", url: "", icon: "link" })
              }
            >
              <PlusIcon strokeWidth={1.5} size={16} aria-hidden />
              Add link
            </Button>
          </div>
        )}
      </form.AppField>
    </form.AppForm>
  );
}
