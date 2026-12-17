import { useEffect } from "react";
import type * as z from "zod";
import { useAppForm } from "@/forms/context.form";
import type { PageBlock } from "@/lib/pages";

/**
 * A form over one block's fields, validated by the block's schema. Every
 * change is reported straight away (the page editor keeps the draft); the
 * form itself is never submitted. When `reveal_errors` changes (the editor
 * found a problem while saving), every field shows its errors.
 */
export function useBlockForm<T extends PageBlock>(
  block: T,
  schema: z.ZodType<T, T>,
  on_change: (block: T) => void,
  reveal_errors: number,
) {
  const form = useAppForm({
    defaultValues: block,
    validators: { onChange: schema },
    listeners: {
      onChange: ({ formApi }) => on_change(formApi.state.values),
    },
  });

  useEffect(() => {
    // Submitting touches and validates every field; there's no onSubmit.
    if (reveal_errors > 0) void form.handleSubmit();
  }, [form, reveal_errors]);

  return form;
}
