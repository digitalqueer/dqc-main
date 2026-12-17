import { Form } from "@dqc/ui/Form";
import { useAppForm } from "@dqc/ui/form";
import { useToast } from "@dqc/ui/Toast";
import { useServerFn } from "@tanstack/react-start";
import { KeyRoundIcon } from "lucide-react";
import {
  API_KEY_EXPIRIES,
  API_KEY_EXPIRY_LABELS,
  type NewApiKeyInput,
  newApiKeySchema,
} from "@/lib/api-keys";
import { createApiKey } from "@/server/functions/api-keys.functions";

export type CreatedApiKey = Awaited<ReturnType<typeof createApiKey>>;

interface NewApiKeyFormProps {
  on_cancel: () => void;
  /** Called with the new key, the only time it's available. */
  on_created: (created: CreatedApiKey) => void;
}

const EXPIRY_OPTIONS = API_KEY_EXPIRIES.map((value) => ({
  value,
  label: API_KEY_EXPIRY_LABELS[value],
}));

/** A new key's name and how long it lasts. */
export function NewApiKeyForm({ on_cancel, on_created }: NewApiKeyFormProps) {
  const create = useServerFn(createApiKey);
  const toast = useToast();

  const form = useAppForm({
    defaultValues: { name: "", expires: "never" } as NewApiKeyInput,
    validators: { onChange: newApiKeySchema },
    onSubmit: async ({ value }) => {
      try {
        on_created(await create({ data: value }));
      } catch (error) {
        toast.danger({
          title: "Couldn't make the key",
          description: error instanceof Error ? error.message : undefined,
        });
      }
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
          <form.AppField name="name">
            {(field) => (
              <field.TextField
                label="Name"
                description="What uses it, so it's clear later whether it can be revoked."
                placeholder="dqc.dev"
                autoComplete="off"
              />
            )}
          </form.AppField>
          <form.AppField name="expires">
            {(field) => (
              <field.SelectField label="Expires" options={EXPIRY_OPTIONS} />
            )}
          </form.AppField>
        </div>
        <form.FormActions
          submit_label="Make Key"
          submit_icon={<KeyRoundIcon strokeWidth={1.5} size={16} aria-hidden />}
          on_cancel={on_cancel}
        />
      </Form>
    </form.AppForm>
  );
}
