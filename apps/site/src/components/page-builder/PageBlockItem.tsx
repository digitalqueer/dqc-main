import {
  ChevronUpIcon,
  GripIcon,
  PencilLineIcon,
  Trash2Icon,
} from "lucide-react";
import { type ReactNode, useId } from "react";
import Button from "@/components/_ui/Button";
import type { SortableHandleProps } from "@/components/_ui/SortableList";
import {
  PAGE_BLOCK_LABELS,
  type PageBlock,
  pageBlockSummary,
} from "@/lib/pages";

interface PageBlockItemProps {
  block: PageBlock;
  /** Wires the grip button up as this block's drag handle. */
  drag_handle: SortableHandleProps;
  /** Whether its fields are showing. */
  is_open: boolean;
  on_toggle: () => void;
  on_remove: () => void;
  /** The block's fields. Kept mounted while closed, so text editors keep their undo history. */
  children: ReactNode;
}

/** One block in the page editor: what it is, what it says, and its fields. */
export function PageBlockItem({
  block,
  drag_handle,
  is_open,
  on_toggle,
  on_remove,
  children,
}: PageBlockItemProps) {
  const fields_id = useId();
  const label = PAGE_BLOCK_LABELS[block.type];
  const summary = pageBlockSummary(block);

  return (
    <div
      id={`block-${block.id}`}
      className="flex flex-col gap-4 border border-neutral-700 p-2"
    >
      <div className="flex items-start gap-4">
        <Button size="icon" {...drag_handle}>
          <GripIcon strokeWidth={1.5} size={16} aria-hidden />
        </Button>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-sm text-neutral-300">{label}</p>
          <p className="truncate font-medium">
            {summary || (
              <span className="font-normal text-neutral-300 italic">Empty</span>
            )}
          </p>
        </div>
        <Button
          size="icon"
          aria-expanded={is_open}
          aria-controls={fields_id}
          aria-label={`${is_open ? "Close" : "Edit"} ${label} block`}
          title={is_open ? "Close" : "Edit"}
          onClick={on_toggle}
        >
          {is_open ? (
            <ChevronUpIcon strokeWidth={1.5} size={16} aria-hidden />
          ) : (
            <PencilLineIcon strokeWidth={1.5} size={16} aria-hidden />
          )}
        </Button>
        <Button
          size="icon"
          aria-label={`Remove ${label} block`}
          title="Remove"
          onClick={on_remove}
        >
          <Trash2Icon strokeWidth={1.5} size={16} aria-hidden />
        </Button>
      </div>
      <div id={fields_id} hidden={!is_open} className="flex flex-col gap-2">
        {children}
      </div>
    </div>
  );
}
