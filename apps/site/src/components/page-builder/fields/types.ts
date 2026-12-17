import type { MediaViewStore } from "@/components/rich-text/mediaViewStore";
import type { PageBlock, PageData } from "@/lib/pages";

/** What the page editor hands each block's fields. */
export interface BlockFieldsProps<T extends PageBlock> {
  block: T;
  /** Called with the whole block after every change. */
  on_change: (block: T) => void;
  /**
   * Called instead of `on_change` when a block's editor first reports what it
   * loaded: the same content in the editor's own JSON, which isn't an edit.
   */
  on_normalize: (block: T) => void;
  /** Changes when the editor wants every field to show its errors. */
  reveal_errors: number;
  /** Shared by every text block and the preview, so images load once. */
  media_store: MediaViewStore;
  /** What the preview shows besides the blocks, e.g. the datasets a table can show. */
  preview_data: PageData;
}
