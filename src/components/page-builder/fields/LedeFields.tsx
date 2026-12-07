import { ledeBlockSchema, type PageBlockOf } from "@/lib/pages";
import type { BlockFieldsProps } from "./types";
import { useBlockForm } from "./useBlockForm";

export function LedeFields({
  block,
  on_change,
  reveal_errors,
}: BlockFieldsProps<PageBlockOf<"lede">>) {
  const form = useBlockForm(block, ledeBlockSchema, on_change, reveal_errors);

  return (
    <form.AppForm>
      <form.AppField name="text">
        {(field) => (
          <field.TextAreaField
            label="Text"
            placeholder="Who you are, in a sentence or two"
            rows={3}
          />
        )}
      </form.AppField>
      <p className="text-sm text-neutral-300">
        Shown large. When it's the first block, it's the page's heading.
      </p>
    </form.AppForm>
  );
}
