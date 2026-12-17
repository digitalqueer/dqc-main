import { useStore } from "@tanstack/react-form-start";
import { useServerFn } from "@tanstack/react-start";
import { PlusIcon, SaveIcon, Undo2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import Button from "@/components/_ui/Button";
import { Form } from "@/components/_ui/Form";
import { ListItemControls } from "@/components/page-builder/fields/ListItemControls";
import {
  useSaveShortcut,
  useUnsavedChangesGuard,
} from "@/components/rich-text/useRichTextDocument";
import { useAppForm } from "@/forms/context.form";
import {
  MENU_MAX_ITEMS,
  MENU_OTHER_LINK,
  type MenuInput,
  type MenuItemInput,
  type MenuPageOption,
  menuSchema,
  newMenuItem,
} from "@/lib/menu";
import { LINK_ICON_LABELS, LINK_ICONS } from "@/lib/pages";
import { saveMenu } from "@/server/functions/menu.functions";
import { useMutationFeedback } from "./useMutationFeedback";

const ICON_OPTIONS = LINK_ICONS.map((value) => ({
  value,
  label: LINK_ICON_LABELS[value],
}));

interface MenuFormProps {
  items: MenuItemInput[];
  /** Every page, for "Links to". */
  pages: MenuPageOption[];
  /** Called after the menu is saved, e.g. to reload the header. */
  on_saved: () => void | Promise<void>;
}

/**
 * The header's menu: its items in order, each a page or another link, with a
 * label and an icon. Saving replaces the whole menu.
 */
function MenuForm({ items, pages, on_saved }: MenuFormProps) {
  const save = useServerFn(saveMenu);
  const run = useMutationFeedback("the menu");
  // What's saved, as JSON, to tell whether there are changes.
  const [saved, set_saved] = useState(() => JSON.stringify(items));

  const form = useAppForm({
    defaultValues: { items } as MenuInput,
    validators: { onChange: menuSchema },
    onSubmit: async ({ value }) => {
      const result = await run("update", () => save({ data: value }));
      if (!result) return;
      set_saved(JSON.stringify(value.items));
      await on_saved();
    },
  });

  const values = useStore(form.store, (state) => state.values.items);
  const is_dirty = JSON.stringify(values) !== saved;
  useUnsavedChangesGuard(is_dirty);
  useSaveShortcut(() => {
    if (is_dirty) void form.handleSubmit();
  });

  const pages_by_id = useMemo(
    () => new Map(pages.map((page) => [page.id, page])),
    [pages],
  );
  const links_to_options = useMemo(
    () => [
      ...pages.map((page) => ({
        value: page.id,
        label: `${page.title} (${page.path})${page.isPublished ? "" : " · not published"}`,
      })),
      { value: MENU_OTHER_LINK, label: "Another link (a section or a site)" },
    ],
    [pages],
  );

  return (
    <form.AppForm>
      <Form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
      >
        <form.AppField name="items" mode="array">
          {(list) => (
            <div className="flex flex-col gap-4">
              {list.state.value.map((item, index) => {
                const page = pages_by_id.get(item.links_to);
                return (
                  <fieldset
                    // Items have no ids of their own; the order is what identifies them.
                    // biome-ignore lint/suspicious/noArrayIndexKey: see above
                    key={index}
                    className="flex flex-col gap-2 border border-neutral-700 p-3"
                  >
                    <legend className="sr-only">Item {index + 1}</legend>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_12rem]">
                      <form.AppField name={`items[${index}].links_to`}>
                        {(field) => (
                          <field.SelectField
                            label="Links to"
                            options={links_to_options}
                          />
                        )}
                      </form.AppField>
                      <form.AppField name={`items[${index}].label`}>
                        {(field) => (
                          <field.TextField
                            label={page ? "Label (optional)" : "Label"}
                            placeholder={page ? page.title : "Thoughts"}
                            autoComplete="off"
                          />
                        )}
                      </form.AppField>
                      <form.AppField name={`items[${index}].icon`}>
                        {(field) => (
                          <field.SelectField
                            label="Icon"
                            options={ICON_OPTIONS}
                          />
                        )}
                      </form.AppField>
                      {item.links_to === MENU_OTHER_LINK && (
                        <form.AppField name={`items[${index}].url`}>
                          {(field) => (
                            <field.TextField
                              className="sm:col-span-3"
                              label="Link"
                              placeholder="/thoughts"
                              autoComplete="off"
                            />
                          )}
                        </form.AppField>
                      )}
                    </div>
                    {page && !page.isPublished && (
                      <p className="text-sm text-neutral-300">
                        Hidden from the menu until the page is published.
                      </p>
                    )}
                    <ListItemControls
                      label={`item ${index + 1}`}
                      index={index}
                      count={list.state.value.length}
                      min={0}
                      on_move={(from, to) => list.moveValue(from, to)}
                      on_remove={(at) => list.removeValue(at)}
                    />
                  </fieldset>
                );
              })}
              {list.state.value.length === 0 && (
                <p className="text-neutral-300 italic">
                  No items. The menu button is hidden until there's one.
                </p>
              )}
              <Button
                className="self-start"
                disabled={list.state.value.length >= MENU_MAX_ITEMS}
                onClick={() => list.pushValue(newMenuItem())}
              >
                <PlusIcon strokeWidth={1.5} size={16} aria-hidden />
                Add item
              </Button>
            </div>
          )}
        </form.AppField>
        <p className="text-sm opacity-80">
          An item that links to a page follows it: its address, its title
          (unless the item has a label), and whether it's published. Use another
          link for the site's sections (/thoughts, /projects) or another site,
          which opens in a new tab. ⌘/Ctrl+S saves.
        </p>
        <div className="flex gap-2">
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(is_submitting) => (
              <Button
                type="submit"
                disabled={!is_dirty}
                loading={is_submitting}
              >
                <SaveIcon strokeWidth={1.5} size={16} aria-hidden />
                Save menu
              </Button>
            )}
          </form.Subscribe>
          {is_dirty && (
            <Button
              onClick={() =>
                form.reset({ items: JSON.parse(saved) as MenuItemInput[] })
              }
            >
              <Undo2Icon strokeWidth={1.5} size={16} aria-hidden />
              Discard changes
            </Button>
          )}
        </div>
      </Form>
    </form.AppForm>
  );
}

export { MenuForm };
