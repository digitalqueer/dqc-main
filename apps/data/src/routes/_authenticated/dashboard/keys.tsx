import { useConfirm } from "@dqc/ui/AlertDialog";
import Button from "@dqc/ui/Button";
import Dialog from "@dqc/ui/Dialog";
import { LocalTime } from "@dqc/ui/LocalTime";
import Main from "@dqc/ui/Main";
import { useToast } from "@dqc/ui/Toast";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckIcon, CopyIcon, KeyRoundIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { type CreatedApiKey, NewApiKeyForm } from "@/components/NewApiKeyForm";
import { pageTitle } from "@/lib/app";
import {
  listApiKeys,
  revokeApiKey,
} from "@/server/functions/api-keys.functions";

export const Route = createFileRoute("/_authenticated/dashboard/keys")({
  staticData: { breadcrumb: "API Keys" },
  loader: () => listApiKeys(),
  head: () => ({ meta: [{ title: pageTitle("API Keys") }] }),
  component: RouteComponent,
});

type ApiKeyItem = Awaited<ReturnType<typeof listApiKeys>>["keys"][number];

/** When it expires, or that it has. */
function Expiry({ expires_at }: { expires_at: Date | null }) {
  if (!expires_at) return <>Doesn't expire</>;
  const has_expired = new Date(expires_at).getTime() <= Date.now();
  return (
    <>
      {has_expired ? "Expired " : "Expires "}
      <LocalTime date={expires_at} />
    </>
  );
}

/** The new key, shown once, with a button to copy it. */
function CreatedKey({
  created,
  on_done,
}: {
  created: CreatedApiKey;
  on_done: () => void;
}) {
  const toast = useToast();
  const [has_copied, set_has_copied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(created.key);
      set_has_copied(true);
    } catch {
      toast.danger({
        title: "Couldn't copy the key",
        description: "Select it and copy it instead.",
      });
    }
  };

  return (
    <div className="flex flex-col gap-4 px-2">
      <p>
        Copy the key for <strong>{created.name}</strong> now. Only a hash of it
        is kept, so it can't be shown again.
      </p>
      <div className="flex items-center gap-2">
        <input
          readOnly
          aria-label={`The key for ${created.name}`}
          value={created.key}
          onFocus={(e) => e.target.select()}
          className="min-w-0 flex-1 border border-neutral-700 bg-neutral-900 px-2 py-1 font-mono text-sm"
        />
        <Button onClick={copy}>
          {has_copied ? (
            <CheckIcon strokeWidth={1.5} size={16} aria-hidden />
          ) : (
            <CopyIcon strokeWidth={1.5} size={16} aria-hidden />
          )}
          <span>{has_copied ? "Copied" : "Copy"}</span>
        </Button>
      </div>
      <div className="-mx-2 flex border-t px-2 pt-2">
        <Button className="ml-auto" onClick={on_done}>
          Done
        </Button>
      </div>
    </div>
  );
}

function RouteComponent() {
  const { keys, api_origin } = Route.useLoaderData();
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const revoke = useServerFn(revokeApiKey);
  // null: closed; "form": making a key; a key: showing the one just made.
  const [dialog, set_dialog] = useState<"form" | CreatedApiKey | null>(null);

  const close_dialog = async () => {
    const had_created = dialog !== null && dialog !== "form";
    set_dialog(null);
    if (had_created) await router.invalidate();
  };

  const revoke_key = async (item: ApiKeyItem) => {
    const name = item.name ?? "this key";
    const confirmed = await confirm({
      title: `Revoke ${name}?`,
      description:
        "It stops working at once, and anything that uses it can't read the API until it has a new key.",
      confirm_label: "Revoke key",
      is_destructive: true,
    });
    if (!confirmed) return;
    try {
      await revoke({ data: { id: item.id } });
      toast.success({ title: `Revoked ${name}` });
    } catch (error) {
      toast.danger({
        title: `Couldn't revoke ${name}`,
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      await router.invalidate();
    }
  };

  return (
    <Main>
      <section className="flex flex-col gap-4">
        <div className="flex gap-8">
          <h2 className="text-2xl font-semibold">API Keys</h2>
          <Button
            size="icon"
            aria-label="New key"
            title="New key"
            onClick={() => set_dialog("form")}
          >
            <KeyRoundIcon strokeWidth={1.5} size={16} aria-hidden />
          </Button>
        </div>
        <div className="-mt-2 flex flex-col gap-2 text-sm text-neutral-300">
          <p>
            Keys let DQC's apps, like the site's tables, read the data
            platform's API. Give each app its own key, so one can be revoked
            without breaking the others. Each key can make 600 requests a
            minute.
          </p>
          <p>A request sends its key in the x-api-key header:</p>
          <pre className="overflow-x-auto border border-neutral-700 p-2">
            <code>
              curl -H "x-api-key: dqcd_…" {api_origin}/api/v1/datasets
            </code>
          </pre>
        </div>
        {keys.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {keys.map((item) => (
              <li
                key={item.id}
                className="flex items-start gap-4 border border-neutral-700 p-2"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="font-medium">
                    {item.name}{" "}
                    <span className="font-mono text-sm font-normal text-neutral-300">
                      {item.start}…
                    </span>
                  </p>
                  <p className="text-sm text-neutral-300">
                    Made by {item.createdBy ?? "someone who's since left"}{" "}
                    <LocalTime date={item.createdAt} /> ·{" "}
                    {item.lastRequest ? (
                      <>
                        Last used <LocalTime date={item.lastRequest} />
                      </>
                    ) : (
                      "Never used"
                    )}{" "}
                    · <Expiry expires_at={item.expiresAt} />
                    {!item.enabled && " · Disabled"}
                  </p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Revoke ${item.name}`}
                  title="Revoke"
                  onClick={() => void revoke_key(item)}
                >
                  <Trash2Icon strokeWidth={1.5} size={16} aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-neutral-300 italic">No keys yet</p>
        )}
      </section>
      <Dialog.Root
        open={dialog !== null}
        onOpenChange={(open) => !open && void close_dialog()}
      >
        <Dialog.Content className="max-w-2xl gap-2">
          {dialog !== null && (
            <>
              <div className="-mx-2 border-b px-2 pb-2">
                <h2 className="text-2xl font-bold">New API Key</h2>
                <p className="text-sm text-neutral-300">
                  {dialog === "form"
                    ? "It can read every dataset in the API."
                    : "Your key is ready."}
                </p>
              </div>
              {dialog === "form" ? (
                <NewApiKeyForm
                  on_cancel={() => void close_dialog()}
                  on_created={(created) => set_dialog(created)}
                />
              ) : (
                <CreatedKey
                  created={dialog}
                  on_done={() => void close_dialog()}
                />
              )}
            </>
          )}
        </Dialog.Content>
      </Dialog.Root>
    </Main>
  );
}
