import Link from "@/components/_ui/Link";
import { type PageBlockOf, teamListBlockSchema } from "@/lib/pages";
import type { BlockFieldsProps } from "./types";
import { useBlockForm } from "./useBlockForm";

export function TeamListFields({
  block,
  on_change,
  reveal_errors,
}: BlockFieldsProps<PageBlockOf<"team_list">>) {
  const form = useBlockForm(
    block,
    teamListBlockSchema,
    on_change,
    reveal_errors,
  );

  return (
    <form.AppForm>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <form.AppField name="heading">
          {(field) => (
            <field.TextField
              label="Heading"
              placeholder="Our Team"
              autoComplete="off"
            />
          )}
        </form.AppField>
        <form.AppField name="anchor">
          {(field) => (
            <field.TextField
              label="Anchor (optional)"
              description="Lets links jump to the list, e.g. #our-team"
              placeholder="our-team"
              autoComplete="off"
            />
          )}
        </form.AppField>
      </div>
      <p className="text-sm text-neutral-300">
        Lists everyone with a published bio, in the order set on the Team page.{" "}
        <Link
          to="/dashboard/team"
          target="_blank"
          size="sm"
          className="inline-flex"
        >
          Manage the Team
          <span className="sr-only"> (opens in a new tab)</span>
        </Link>
      </p>
    </form.AppForm>
  );
}
