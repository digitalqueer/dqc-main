import Button from "@dqc/ui/Button";
import { LocalTime } from "@dqc/ui/LocalTime";
import { EyeIcon, EyeOffIcon, SaveIcon, SendIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { PublishStatus } from "@/lib/rich-text";
import type { PublishAction } from "./usePublishActions";

function StatusLine({
  status,
  is_dirty,
}: {
  status: PublishStatus;
  is_dirty: boolean;
}) {
  return (
    <p className="text-sm opacity-80">
      {status.isPublished && status.publishedAt ? (
        <>
          Published <LocalTime date={status.publishedAt} />
        </>
      ) : (
        "Not published"
      )}
      {status.hasUnpublishedChanges && status.draftUpdatedAt && (
        <>
          {" · "}Draft saved <LocalTime date={status.draftUpdatedAt} />
          {status.isPublished && " (not published yet)"}
        </>
      )}
      {is_dirty && " · Unsaved changes"}
    </p>
  );
}

interface PublishingHeaderProps {
  /** The page heading, e.g. the project or post name. */
  title: ReactNode;
  /** Shown under the status line, e.g. the public URL. */
  details?: ReactNode;
  status: PublishStatus;
  /** The editor has changes that aren't saved yet. */
  is_dirty: boolean;
  pending: PublishAction | null;
  is_previewing: boolean;
  on_preview_toggle: () => void;
  on_save: () => void;
  on_publish: () => void;
  /** Omit to leave out Unpublish. */
  on_unpublish?: () => void;
  /** Extra buttons after Publish/Unpublish, e.g. a link to the live page. */
  actions?: ReactNode;
}

/**
 * The top of an editor whose draft is saved separately from what's
 * published: its title and status, then Preview, Save draft, Publish and
 * Unpublish.
 */
export function PublishingHeader({
  title,
  details,
  status,
  is_dirty,
  pending,
  is_previewing,
  on_preview_toggle,
  on_save,
  on_publish,
  on_unpublish,
  actions,
}: PublishingHeaderProps) {
  const is_up_to_date =
    status.isPublished && !is_dirty && !status.hasUnpublishedChanges;

  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-2xl font-bold">{title}</h2>
        <StatusLine status={status} is_dirty={is_dirty} />
        {details}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button aria-pressed={is_previewing} onClick={on_preview_toggle}>
          {is_previewing ? (
            <EyeOffIcon strokeWidth={1.5} size={16} aria-hidden />
          ) : (
            <EyeIcon strokeWidth={1.5} size={16} aria-hidden />
          )}
          {is_previewing ? "Keep writing" : "Preview"}
        </Button>
        <Button
          onClick={on_save}
          disabled={!is_dirty || pending !== null}
          loading={pending === "save"}
          aria-keyshortcuts="Meta+S Control+S"
        >
          <SaveIcon strokeWidth={1.5} size={16} aria-hidden />
          Save draft
        </Button>
        <Button
          variant="success"
          onClick={on_publish}
          disabled={is_up_to_date || pending !== null}
          loading={pending === "publish"}
        >
          <SendIcon strokeWidth={1.5} size={16} aria-hidden />
          {status.isPublished ? "Publish changes" : "Publish"}
        </Button>
        {status.isPublished && on_unpublish && (
          <Button
            variant="warning"
            onClick={on_unpublish}
            disabled={pending !== null}
            loading={pending === "unpublish"}
          >
            Unpublish
          </Button>
        )}
        {actions}
      </div>
    </div>
  );
}
