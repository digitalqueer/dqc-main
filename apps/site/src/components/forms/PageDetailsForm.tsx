import { useServerFn } from "@tanstack/react-start";
import { useConfirm } from "@/components/_ui/AlertDialog";
import { Form } from "@/components/_ui/Form";
import { useAppForm } from "@/forms/context.form";
import {
  type PageDetailsInput,
  pageDetailsSchema,
  pageSlugFromPath,
} from "@/lib/pages";
import {
  deletePage,
  updatePageDetails,
} from "@/server/functions/pages.functions";
import {
  type RecordFormProps,
  useMutationFeedback,
} from "./useMutationFeedback";

/** The editable details of a page. */
export interface PageDetails {
  id: string;
  path: string;
  title: string;
  description: string | null;
  shareTitle: string | null;
  /** / and /about: always there, so they can't be moved or deleted. */
  isFixed: boolean;
  isPublished: boolean;
}

interface PageDetailsFormProps extends RecordFormProps<PageDetails> {
  item: PageDetails;
  /** Called after the details are saved. */
  on_saved: () => void | Promise<void>;
  /** Called after the page is deleted (never for / or /about). */
  on_deleted: () => void | Promise<void>;
}

/**
 * A page's title, slug, description and share card text. Its blocks are
 * edited in the page editor.
 */
function PageDetailsForm({
  item,
  on_cancel,
  on_saved,
  on_deleted,
}: PageDetailsFormProps) {
  const update = useServerFn(updatePageDetails);
  const remove = useServerFn(deletePage);
  const run = useMutationFeedback("page");
  const confirm = useConfirm();

  const form = useAppForm({
    defaultValues: {
      title: item.title,
      description: item.description ?? "",
      shareTitle: item.shareTitle ?? "",
      ...(!item.isFixed && { slug: pageSlugFromPath(item.path) }),
    } as PageDetailsInput,
    validators: { onChange: pageDetailsSchema },
    onSubmit: async ({ value }) => {
      const saved = await run("update", () =>
        update({ data: { ...value, id: item.id } }),
      );
      if (saved) await on_saved();
    },
  });

  const handle_delete = async () => {
    const confirmed = await confirm({
      title: `Delete "${item.title}"?`,
      description: item.isPublished
        ? "It's published, so it will disappear from the site and from the menu. This can't be undone."
        : "It comes out of the menu too. This can't be undone.",
      confirm_label: "Delete page",
      is_destructive: true,
    });
    if (!confirmed) return;
    const deleted = await run("delete", () =>
      remove({ data: { id: item.id } }),
    );
    if (deleted) await on_deleted();
  };

  return (
    <form.AppForm>
      <Form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
      >
        <div className="flex flex-col gap-2 px-2 pb-4">
          <form.AppField name="title">
            {(field) => (
              <field.TextField
                label="Title"
                description="The page's name in the admin, the browser tab and link previews (the home page keeps the site's). It's live as soon as it's saved."
                placeholder="About"
                autoComplete="off"
              />
            )}
          </form.AppField>
          {!item.isFixed && (
            <form.AppField name="slug">
              {(field) => (
                <field.TextField
                  label="Slug (/…)"
                  description={
                    item.isPublished
                      ? "This page is live, so changing its slug changes its URL and breaks existing links to it. The menu follows it."
                      : "The page's address on the site."
                  }
                  placeholder="impact-fellowship"
                  autoComplete="off"
                />
              )}
            </form.AppField>
          )}
          <form.AppField name="description">
            {(field) => (
              <field.TextAreaField
                label="Description (optional)"
                placeholder="For search results and link previews. Leave it blank to use the site's."
                rows={3}
              />
            )}
          </form.AppField>
          <form.AppField name="shareTitle">
            {(field) => (
              <field.TextField
                label="Share card text (optional)"
                description="The large text on the image link previews show. Leave it blank to use the page's name."
                placeholder="Building an Infrastructure for Change"
                autoComplete="off"
              />
            )}
          </form.AppField>
        </div>
        <form.FormActions
          submit_label="Save Changes"
          on_cancel={on_cancel}
          on_delete={item.isFixed ? undefined : handle_delete}
        />
      </Form>
    </form.AppForm>
  );
}

export { PageDetailsForm };
