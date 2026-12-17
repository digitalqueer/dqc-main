import FieldInfo from "@/components/_ui/FieldInfo";
import { LABEL_CLASSES } from "@/components/_ui/InputField";
import Link from "@/components/_ui/Link";
import { Select } from "@/components/_ui/Select";
import { useFieldContext } from "@/forms/context.form";
import { useFormFieldId } from "@/hooks/useFormFieldId";
import {
  type PageBlockOf,
  PROJECT_LIST_MAX,
  projectListBlockSchema,
} from "@/lib/pages";
import type { BlockFieldsProps } from "./types";
import { useBlockForm } from "./useBlockForm";

const LIMIT_OPTIONS = Array.from(
  { length: PROJECT_LIST_MAX },
  (_, index) => index + 1,
);

/** How many projects to list: a number, so not SelectField (which holds strings). */
function LimitField() {
  const field = useFieldContext<number>();
  const field_id = useFormFieldId(field);
  return (
    <fieldset className="self-end">
      <label className={LABEL_CLASSES} htmlFor={field_id}>
        How many
      </label>
      <Select
        id={field_id}
        value={String(field.state.value)}
        onBlur={() => field.handleBlur()}
        onChange={(e) => field.handleChange(Number(e.target.value))}
      >
        {LIMIT_OPTIONS.map((count) => (
          <option key={count} value={count}>
            Up to {count}
          </option>
        ))}
      </Select>
      <FieldInfo field={field} />
    </fieldset>
  );
}

export function ProjectListFields({
  block,
  on_change,
  reveal_errors,
}: BlockFieldsProps<PageBlockOf<"project_list">>) {
  const form = useBlockForm(
    block,
    projectListBlockSchema,
    on_change,
    reveal_errors,
  );

  return (
    <form.AppForm>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_12rem]">
        <form.AppField name="heading">
          {(field) => (
            <field.TextField
              label="Heading"
              description="Links to the Projects page"
              placeholder="Public Works & Projects"
              autoComplete="off"
            />
          )}
        </form.AppField>
        <form.AppField name="limit">{() => <LimitField />}</form.AppField>
      </div>
      <p className="text-sm text-neutral-300">
        Lists active projects in the order set on the Projects page.{" "}
        <Link
          to="/dashboard/projects"
          target="_blank"
          size="sm"
          className="inline-flex"
        >
          Manage Projects
          <span className="sr-only"> (opens in a new tab)</span>
        </Link>
      </p>
    </form.AppForm>
  );
}
