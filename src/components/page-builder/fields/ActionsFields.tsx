import { PlusIcon } from "lucide-react";
import Button from "@/components/_ui/Button";
import {
  ACTION_KIND_LABELS,
  ACTION_KINDS,
  actionsBlockSchema,
  type PageBlockOf,
} from "@/lib/pages";
import { ListItemControls } from "./ListItemControls";
import type { BlockFieldsProps } from "./types";
import { useBlockForm } from "./useBlockForm";

const MAX_ACTIONS = 4;

const KIND_OPTIONS = ACTION_KINDS.map((value) => ({
  value,
  label: ACTION_KIND_LABELS[value],
}));

export function ActionsFields({
  block,
  on_change,
  reveal_errors,
}: BlockFieldsProps<PageBlockOf<"actions">>) {
  const form = useBlockForm(
    block,
    actionsBlockSchema,
    on_change,
    reveal_errors,
  );

  return (
    <form.AppForm>
      <form.AppField name="actions" mode="array">
        {(actions) => (
          <div className="flex flex-col gap-4">
            {actions.state.value.map((action, index) => (
              <fieldset
                // Buttons have no ids of their own; the order is what identifies them.
                // biome-ignore lint/suspicious/noArrayIndexKey: see above
                key={index}
                className="flex flex-col gap-2 border-l border-neutral-700 pl-3"
              >
                <legend className="sr-only">Button {index + 1}</legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[14rem_1fr_1fr]">
                  <form.AppField name={`actions[${index}].kind`}>
                    {(field) => (
                      <field.SelectField label="Does" options={KIND_OPTIONS} />
                    )}
                  </form.AppField>
                  <form.AppField name={`actions[${index}].label`}>
                    {(field) => (
                      <field.TextField
                        label="Label"
                        placeholder={
                          action.kind === "contact"
                            ? "Looking to Connect?"
                            : "See More About the Collective"
                        }
                        autoComplete="off"
                      />
                    )}
                  </form.AppField>
                  {action.kind === "link" && (
                    <form.AppField name={`actions[${index}].url`}>
                      {(field) => (
                        <field.TextField
                          label="Link"
                          placeholder="/about"
                          autoComplete="off"
                        />
                      )}
                    </form.AppField>
                  )}
                </div>
                <ListItemControls
                  label={`button ${index + 1}`}
                  index={index}
                  count={actions.state.value.length}
                  on_move={(from, to) => actions.moveValue(from, to)}
                  on_remove={(at) => actions.removeValue(at)}
                />
              </fieldset>
            ))}
            <Button
              className="self-start"
              disabled={actions.state.value.length >= MAX_ACTIONS}
              onClick={() =>
                actions.pushValue({ kind: "link", label: "", url: "" })
              }
            >
              <PlusIcon strokeWidth={1.5} size={16} aria-hidden />
              Add button
            </Button>
          </div>
        )}
      </form.AppField>
    </form.AppForm>
  );
}
