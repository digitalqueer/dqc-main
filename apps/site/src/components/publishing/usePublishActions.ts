import { useConfirm } from "@dqc/ui/AlertDialog";
import { useToast } from "@dqc/ui/Toast";
import { useState } from "react";
import type { PublishStatus } from "@/lib/rich-text";

export type PublishAction = "save" | "publish" | "unpublish";

interface PublishActionsOptions<T> {
  /** "page", "post" or "bio": used in messages. */
  noun: string;
  /** Called with the status each successful action reports. */
  on_status_change: (status: PublishStatus) => void;
  save_draft: (content: T) => Promise<PublishStatus>;
  publish: (content: T) => Promise<PublishStatus>;
  /** Omit when the thing can't be taken down (e.g. a page a route serves). */
  unpublish?: () => Promise<PublishStatus>;
  /** Asked before unpublishing, e.g. `Unpublish "Hello"?` and what's kept. */
  unpublish_confirmation?: { title: string; description: string };
}

/**
 * Save draft, Publish and Unpublish for content whose draft is saved
 * separately from what's published, each reported with a toast. One action
 * runs at a time; `pending` says which.
 */
export function usePublishActions<T>({
  noun,
  on_status_change,
  save_draft,
  publish,
  unpublish,
  unpublish_confirmation,
}: PublishActionsOptions<T>) {
  const toast = useToast();
  const confirm = useConfirm();
  const [pending, set_pending] = useState<PublishAction | null>(null);
  const Noun = noun.charAt(0).toUpperCase() + noun.slice(1);

  /** Saves or publishes `content`. Resolves to whether it worked. */
  const write = async (action: "save" | "publish", content: T) => {
    if (pending) return false;
    set_pending(action);
    try {
      const mutation = action === "save" ? save_draft : publish;
      on_status_change(await mutation(content));
      toast.success({
        title: action === "save" ? "Draft saved" : `${Noun} published`,
      });
      return true;
    } catch (error) {
      toast.danger({
        title:
          action === "save"
            ? "Couldn't save the draft"
            : `Couldn't publish the ${noun}`,
        description: error instanceof Error ? error.message : undefined,
      });
      return false;
    } finally {
      set_pending(null);
    }
  };

  const take_down = async () => {
    if (pending || !unpublish) return;
    const confirmed = await confirm({
      title: unpublish_confirmation?.title ?? `Unpublish this ${noun}?`,
      description:
        unpublish_confirmation?.description ??
        "It comes off the site, but the draft is kept.",
      confirm_label: "Unpublish",
      is_destructive: true,
    });
    if (!confirmed) return;
    set_pending("unpublish");
    try {
      on_status_change(await unpublish());
      toast.success({ title: `${Noun} unpublished` });
    } catch (error) {
      toast.danger({
        title: `Couldn't unpublish the ${noun}`,
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      set_pending(null);
    }
  };

  return { pending, write, take_down: unpublish ? take_down : undefined };
}
