// Admin: one message from the contact form, and the actions on it.
import { isNotFound, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangleIcon,
  MailIcon,
  MailOpenIcon,
  NewspaperIcon,
  ReplyIcon,
  Trash2Icon,
} from "lucide-react";
import { type ComponentProps, useId, useState } from "react";
import { useConfirm } from "@/components/_ui/AlertDialog";
import Button from "@/components/_ui/Button";
import Link from "@/components/_ui/Link";
import { LocalTime } from "@/components/_ui/LocalTime";
import { useToast } from "@/components/_ui/Toast";
import { contactName, replyHref } from "@/lib/contact";
import { getSite } from "@/lib/site";
import { cn } from "@/lib/utils";
import {
  deleteContactRequest,
  type listContactRequests,
  setContactRequestRead,
} from "@/server/functions/contact.functions";

export type ContactRequestSummary = Awaited<
  ReturnType<typeof listContactRequests>
>["unread"][number];

/** Mark read/new and delete, with toasts; refreshes the page's data after. */
export function useContactRequestActions() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const set_read = useServerFn(setContactRequestRead);
  const delete_request = useServerFn(deleteContactRequest);
  const [busy_id, set_busy_id] = useState<string | null>(null);

  const run = async (
    item: ContactRequestSummary,
    action: () => Promise<unknown>,
    failure: string,
  ) => {
    set_busy_id(item.id);
    try {
      await action();
      return true;
    } catch (reason) {
      toast.danger({
        title: failure,
        description: isNotFound(reason)
          ? "It's already been deleted."
          : reason instanceof Error
            ? reason.message
            : undefined,
      });
      return false;
    } finally {
      await router.invalidate();
      set_busy_id(null);
    }
  };

  return {
    busy_id,
    toggle_read: (item: ContactRequestSummary) => {
      const read = item.readAt === null;
      return run(
        item,
        () => set_read({ data: { id: item.id, read } }),
        read ? "Couldn't mark it read" : "Couldn't mark it new",
      );
    },
    remove: async (item: ContactRequestSummary) => {
      const name = contactName(item);
      const confirmed = await confirm({
        title: `Delete the message from ${name}?`,
        description: "This can't be undone.",
        confirm_label: "Delete message",
        is_destructive: true,
      });
      if (!confirmed) return;
      const deleted = await run(
        item,
        () => delete_request({ data: { id: item.id } }),
        "Couldn't delete the message",
      );
      if (deleted) toast.success({ title: `Deleted the message from ${name}` });
    },
  };
}

interface ContactRequestItemProps extends ComponentProps<"li"> {
  item: ContactRequestSummary;
  /** Shortens long messages to a few lines (the dashboard). */
  is_compact?: boolean;
  is_busy?: boolean;
  on_toggle_read: (item: ContactRequestSummary) => void;
  on_delete: (item: ContactRequestSummary) => void;
}

/** One contact request in an admin list; render inside a <ul>. */
export function ContactRequestItem({
  item,
  is_compact = false,
  is_busy = false,
  on_toggle_read,
  on_delete,
  className,
  ...props
}: ContactRequestItemProps) {
  const { short_name } = getSite();
  const title_id = useId();
  const is_new = item.readAt === null;
  const name = contactName(item);

  return (
    <li
      {...props}
      className={cn(
        "flex flex-col gap-2 border border-neutral-700 p-2",
        className,
      )}
    >
      <div className="flex items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-sm text-neutral-300">
            {is_new && (
              <span className="font-semibold text-neutral-100">New · </span>
            )}
            Received <LocalTime date={item.createdAt} />
          </p>
          <p id={title_id} className="font-medium break-words">
            {name}
          </p>
          <p className="text-sm">
            <a
              href={replyHref(item.email, short_name)}
              className="break-all underline"
            >
              {item.email}
            </a>
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={replyHref(item.email, short_name)}
            size="icon"
            aria-label="Reply by email"
            aria-describedby={title_id}
            title="Reply by email"
          >
            <ReplyIcon strokeWidth={1.5} size={16} />
          </Link>
          <Button
            size="icon"
            aria-label={is_new ? "Mark as read" : "Mark as new"}
            aria-describedby={title_id}
            title={is_new ? "Mark as read" : "Mark as new"}
            disabled={is_busy}
            onClick={() => on_toggle_read(item)}
          >
            {is_new ? (
              <MailOpenIcon strokeWidth={1.5} size={16} />
            ) : (
              <MailIcon strokeWidth={1.5} size={16} />
            )}
          </Button>
          <Button
            size="icon"
            aria-label="Delete"
            aria-describedby={title_id}
            title="Delete"
            disabled={is_busy}
            onClick={() => on_delete(item)}
          >
            <Trash2Icon strokeWidth={1.5} size={16} />
          </Button>
        </div>
      </div>
      {/* Plain text, exactly as sent (React escapes it). */}
      <p
        className={cn(
          "break-words whitespace-pre-wrap",
          is_compact && "line-clamp-4",
        )}
      >
        {item.comment}
      </p>
      {item.communicationsConsent &&
        (item.communicationsId ? (
          <p className="flex items-center gap-2 text-sm text-neutral-300">
            <NewspaperIcon strokeWidth={1.5} size={16} aria-hidden />
            Signed up for {short_name}'s newsletters and communications
          </p>
        ) : (
          <p className="flex items-start gap-2 text-sm text-yellow-200">
            <AlertTriangleIcon
              strokeWidth={1.5}
              size={16}
              aria-hidden
              className="mt-0.5 shrink-0"
            />
            Signed up for {short_name}'s newsletters, but couldn't be added to
            Resend. Add them by hand; the server log says why it failed.
          </p>
        ))}
    </li>
  );
}
