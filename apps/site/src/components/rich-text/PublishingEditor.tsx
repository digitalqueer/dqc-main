import { useToast } from "@dqc/ui/Toast";
import { ClientOnly } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import {
  hasRichTextContent,
  isWithinRichTextLimit,
  type PublishStatus,
  type RichTextDocument,
} from "@/lib/rich-text";
import { PublishingHeader } from "../publishing/PublishingHeader";
import { usePublishActions } from "../publishing/usePublishActions";
import {
  type MediaViewStore,
  useCreateMediaViewStore,
  useRichTextMediaMap,
} from "./mediaViewStore";
import { RichTextEditor } from "./RichTextEditor";
import { RichTextRenderer } from "./RichTextRenderer";
import { RICH_TEXT_PROSE } from "./richTextClasses";
import {
  type RichTextSnapshot,
  useRichTextDocument,
  useSaveShortcut,
  useUnsavedChangesGuard,
} from "./useRichTextDocument";

/** The draft as it will look published, with images from the editor's store. */
function DraftPreview({
  snapshot,
  media_store,
  heading_shift,
}: {
  snapshot: RichTextSnapshot;
  media_store: MediaViewStore;
  heading_shift?: number;
}) {
  const media = useRichTextMediaMap(media_store, snapshot.document);
  return (
    <RichTextRenderer
      document={snapshot.document}
      media={media}
      heading_shift={heading_shift}
      className={RICH_TEXT_PROSE}
    />
  );
}

interface PublishingEditorProps {
  /** The page heading, e.g. the project or post name. */
  title: ReactNode;
  /** Shown under the status line, e.g. the public URL. */
  details?: ReactNode;
  /** "page", "post" or "bio": used in button labels and messages. */
  noun: string;
  /** The saved draft; loaded once, on mount. */
  initial_content: RichTextDocument | null;
  /** Controlled: update it with each status `on_status_change` reports. */
  status: PublishStatus;
  on_status_change: (status: PublishStatus) => void;
  save_draft: (content: RichTextDocument) => Promise<PublishStatus>;
  publish: (content: RichTextDocument) => Promise<PublishStatus>;
  unpublish: () => Promise<PublishStatus>;
  /** Asked before unpublishing, e.g. `Unpublish "Hello"?` and what's kept. */
  unpublish_confirmation: { title: string; description: string };
  /** Extra buttons after Publish/Unpublish, e.g. a link to the live page. */
  actions?: ReactNode;
  /** Accessible name for the writing area. */
  editor_label: string;
  placeholder: string;
  /** Pushes headings down in the preview, matching where the text is published. */
  heading_shift?: number;
}

/**
 * Writes a rich-text document whose draft is saved separately from what's
 * published: Save draft (⌘/Ctrl+S), Preview, Publish, and Unpublish, with a
 * prompt before leaving with unsaved changes.
 */
export function PublishingEditor({
  title,
  details,
  noun,
  initial_content,
  status,
  on_status_change,
  save_draft,
  publish,
  unpublish,
  unpublish_confirmation,
  actions: extra_actions,
  editor_label,
  placeholder,
  heading_shift,
}: PublishingEditorProps) {
  const toast = useToast();
  const [is_previewing, set_is_previewing] = useState(false);
  const draft = useRichTextDocument();
  const { is_dirty } = draft;
  // Shared by the editor and the preview, so images aren't looked up twice.
  const media_store = useCreateMediaViewStore();
  const actions = usePublishActions({
    noun,
    on_status_change,
    save_draft,
    publish,
    unpublish,
    unpublish_confirmation,
  });

  const write = async (action: "save" | "publish") => {
    const snapshot = draft.get_snapshot();
    if (!snapshot || actions.pending) return;
    if (action === "save" && draft.is_saved(snapshot)) return;
    if (action === "publish" && !hasRichTextContent(snapshot.document)) {
      toast.danger({
        title: "Nothing to publish yet",
        description: "Write something first.",
      });
      return;
    }
    if (!isWithinRichTextLimit(snapshot.json)) {
      toast.danger({
        title: `This ${noun} is too large to save`,
        description:
          "Trim it down (long code blocks add up quickly) and try again.",
      });
      return;
    }
    if (await actions.write(action, snapshot.document)) {
      draft.mark_saved(snapshot);
    }
  };

  useSaveShortcut(() => void write("save"));
  useUnsavedChangesGuard(is_dirty);

  // Read on each render; toggling preview re-renders with the latest document.
  const preview = is_previewing ? draft.get_snapshot() : null;

  return (
    <>
      <PublishingHeader
        title={title}
        details={details}
        status={status}
        is_dirty={is_dirty}
        pending={actions.pending}
        is_previewing={is_previewing}
        on_preview_toggle={() => set_is_previewing((previewing) => !previewing)}
        on_save={() => write("save")}
        on_publish={() => write("publish")}
        on_unpublish={actions.take_down}
        actions={extra_actions}
      />
      <ClientOnly
        fallback={
          <div
            aria-hidden
            className="min-h-[27rem] animate-pulse border border-neutral-700"
          />
        }
      >
        {/* Hidden, not unmounted, while previewing so undo history survives. */}
        <div hidden={is_previewing}>
          <RichTextEditor
            initial_content={initial_content}
            on_change={draft.on_change}
            label={editor_label}
            placeholder={placeholder}
            media_store={media_store}
          />
        </div>
        {is_previewing && (
          <section
            aria-label="Preview"
            className="border border-dashed border-neutral-700 p-4"
          >
            {preview && (
              <DraftPreview
                snapshot={preview}
                media_store={media_store}
                heading_shift={heading_shift}
              />
            )}
          </section>
        )}
      </ClientOnly>
      <p className="text-sm opacity-80">
        Markdown shortcuts work as you type: <code>##</code> heading,{" "}
        <code>###</code> subheading, <code>-</code> or <code>1.</code> list,{" "}
        <code>&gt;</code> quote, <code>```</code> code block,{" "}
        <code>**bold**</code>, <code>*italic*</code>, <code>`code`</code>. Press
        ⌘/Ctrl+K to add a link and ⌘/Ctrl+S to save the draft. The image button
        adds an image from the media library.
      </p>
    </>
  );
}
