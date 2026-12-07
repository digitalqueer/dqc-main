import { definitionBlockSchema, type PageBlockOf } from "@/lib/pages";
import type { BlockFieldsProps } from "./types";
import { useBlockForm } from "./useBlockForm";

export function DefinitionFields({
  block,
  on_change,
  reveal_errors,
}: BlockFieldsProps<PageBlockOf<"definition">>) {
  const form = useBlockForm(
    block,
    definitionBlockSchema,
    on_change,
    reveal_errors,
  );

  return (
    <form.AppForm>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <form.AppField name="word">
          {(field) => (
            <field.TextField
              label="Word"
              placeholder="Queer"
              autoComplete="off"
            />
          )}
        </form.AppField>
        <form.AppField name="pronunciation">
          {(field) => (
            <field.TextField
              label="Pronunciation (optional)"
              placeholder="kwir"
              autoComplete="off"
            />
          )}
        </form.AppField>
        <form.AppField name="partOfSpeech">
          {(field) => (
            <field.TextField
              label="Part of speech (optional)"
              placeholder="adjective"
              autoComplete="off"
            />
          )}
        </form.AppField>
      </div>
      <form.AppField name="definition">
        {(field) => (
          <field.TextAreaField
            label="Definition"
            placeholder="beyond or deviating from the usual or expected"
            rows={4}
          />
        )}
      </form.AppField>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <form.AppField name="linkLabel">
          {(field) => (
            <field.TextField
              label="Link label (optional)"
              placeholder="Read More"
              autoComplete="off"
            />
          )}
        </form.AppField>
        <form.AppField name="linkUrl">
          {(field) => (
            <field.TextField
              label="Link (optional)"
              placeholder="/about"
              autoComplete="off"
              className="sm:col-span-2"
            />
          )}
        </form.AppField>
      </div>
    </form.AppForm>
  );
}
