import { ArrowDownIcon, ArrowUpIcon, Trash2Icon } from "lucide-react";
import Button from "@/components/_ui/Button";

interface ListItemControlsProps {
  /** e.g. "link 2", for the buttons' names. */
  label: string;
  index: number;
  count: number;
  /** The fewest items the list may have; Remove is off at that many. */
  min?: number;
  on_move: (from: number, to: number) => void;
  on_remove: (index: number) => void;
}

/** Move up, move down and remove, for one item in a block's list (links, buttons). */
export function ListItemControls({
  label,
  index,
  count,
  min = 1,
  on_move,
  on_remove,
}: ListItemControlsProps) {
  return (
    <div className="flex gap-2">
      <Button
        size="icon"
        aria-label={`Move ${label} up`}
        title="Move up"
        disabled={index === 0}
        onClick={() => on_move(index, index - 1)}
      >
        <ArrowUpIcon strokeWidth={1.5} size={16} aria-hidden />
      </Button>
      <Button
        size="icon"
        aria-label={`Move ${label} down`}
        title="Move down"
        disabled={index === count - 1}
        onClick={() => on_move(index, index + 1)}
      >
        <ArrowDownIcon strokeWidth={1.5} size={16} aria-hidden />
      </Button>
      <Button
        size="icon"
        aria-label={`Remove ${label}`}
        title="Remove"
        disabled={count <= min}
        onClick={() => on_remove(index)}
      >
        <Trash2Icon strokeWidth={1.5} size={16} aria-hidden />
      </Button>
    </div>
  );
}
