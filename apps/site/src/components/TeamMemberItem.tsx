import Button from "@dqc/ui/Button";
import Link from "@dqc/ui/Link";
import { LocalTime } from "@dqc/ui/LocalTime";
import type { SortableHandleProps } from "@dqc/ui/SortableList";
import { cn } from "@dqc/ui/utils";
import { GripIcon, NotebookPenIcon, PencilLineIcon } from "lucide-react";
import type { ComponentProps } from "react";
import type { listTeamMembers } from "@/server/functions/team.functions";

export type TeamMemberAdminItem = Awaited<
  ReturnType<typeof listTeamMembers>
>[number];

interface TeamMemberItemProps extends ComponentProps<"div"> {
  item: TeamMemberAdminItem;
  on_edit_click: (item: TeamMemberAdminItem) => void;
  /** Wires the grip button up as this row's drag handle. */
  drag_handle: SortableHandleProps;
}

function BioStatus({ status }: { status: TeamMemberAdminItem["status"] }) {
  if (status.isPublished && status.publishedAt) {
    return (
      <>
        On the About page since <LocalTime date={status.publishedAt} />
        {status.hasUnpublishedChanges && " · Unpublished changes"}
      </>
    );
  }
  if (status.draftUpdatedAt) {
    return (
      <>
        Not on the About page · draft bio saved{" "}
        <LocalTime date={status.draftUpdatedAt} />
      </>
    );
  }
  return <>Not on the About page · no bio yet</>;
}

/** One person on the admin Team page. */
function TeamMemberItem({
  className,
  item,
  on_edit_click,
  drag_handle,
  ...props
}: TeamMemberItemProps) {
  return (
    <div
      className={cn(
        "flex items-start gap-4 border border-neutral-700 p-2",
        className,
      )}
      {...props}
    >
      <Button size="icon" {...drag_handle}>
        <GripIcon strokeWidth={1.5} size={16} aria-hidden />
      </Button>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-sm text-neutral-300">
          <BioStatus status={item.status} />
        </p>
        <p className="font-medium">
          {item.name}
          {item.pronouns && (
            <span className="text-sm font-normal text-neutral-300">
              {" "}
              {item.pronouns}
            </span>
          )}
        </p>
      </div>
      <Link
        size="icon"
        to="/dashboard/team/$memberId"
        params={{ memberId: item.id }}
        title="Write bio"
      >
        <NotebookPenIcon strokeWidth={1.5} size={16} aria-hidden />
        <span className="sr-only">Write the bio for {item.name}</span>
      </Link>
      <Button
        size="icon"
        aria-label={`Edit ${item.name}`}
        title="Edit details"
        onClick={() => on_edit_click(item)}
      >
        <PencilLineIcon strokeWidth={1.5} size={16} aria-hidden />
      </Button>
    </div>
  );
}

export { TeamMemberItem };
