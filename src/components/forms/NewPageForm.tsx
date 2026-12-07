import { useServerFn } from "@tanstack/react-start";
import { FilePlusIcon } from "lucide-react";
import { useRef } from "react";
import { Form } from "@/components/_ui/Form";
import { useAppForm } from "@/forms/context.form";
import { type NewPageInput, newPageSchema } from "@/lib/pages";
import { toIdentifier } from "@/lib/validation";
import { createPage } from "@/server/functions/pages.functions";
import { useMutationFeedback } from "./useMutationFeedback";

interface NewPageFormProps {
  on_cancel: () => void;
  /** Called with the new page, e.g. to open its editor. */
  on_created: (page: { id: string; path: string }) => void | Promise<void>;
}

/** A new page's title and address. Its blocks are added in the editor. */
function NewPageForm({ on_cancel, on_created }: NewPageFormProps) {
  const create = useServerFn(createPage);
  const run = useMutationFeedback("page");
  // The slug follows the title until it's edited by hand.
  const slug_edited = useRef(false);
  const syncing_slug = useRef(false);

  const form = useAppForm({
    defaultValues: { title: "", slug: "" } as NewPageInput,
    validators: { onChange: newPageSchema },
    onSubmit: async ({ value }) => {
      const page = await run("create", () => create({ data: value }));
      if (page) await on_created(page);
    },
  });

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
          <form.AppField
            name="title"
            listeners={{
              onChange: ({ value }) => {
                if (slug_edited.current) return;
                syncing_slug.current = true;
                form.setFieldValue("slug", toIdentifier(value));
                syncing_slug.current = false;
              },
            }}
          >
            {(field) => (
              <field.TextField
                label="Title"
                placeholder="Impact Fellowship"
                autoComplete="off"
              />
            )}
          </form.AppField>
          <form.AppField
            name="slug"
            listeners={{
              onChange: ({ value }) => {
                // Clearing the slug hands it back to the title.
                if (!syncing_slug.current) slug_edited.current = value !== "";
              },
            }}
          >
            {(field) => (
              <field.TextField
                label="Slug (/…)"
                description="The page's address on the site. Only lowercase letters, numbers, and dashes."
                placeholder="impact-fellowship"
                autoComplete="off"
              />
            )}
          </form.AppField>
        </div>
        <form.FormActions
          submit_label="Create Page"
          submit_icon={<FilePlusIcon strokeWidth={1.5} size={16} aria-hidden />}
          on_cancel={on_cancel}
        />
      </Form>
    </form.AppForm>
  );
}

export { NewPageForm };
