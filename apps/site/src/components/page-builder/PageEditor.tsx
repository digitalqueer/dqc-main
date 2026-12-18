// The admin editor for a page built from blocks: add, reorder, edit and
// remove blocks, preview the draft as the public will see it, and save or
// publish it. Like PublishingEditor, the draft is saved separately from
// what's published. A project's page also has a write-up, written above the
// blocks and saved and published with them.

import { useConfirm } from "@dqc/ui/AlertDialog";
import Dropdown from "@dqc/ui/Dropdown";
import Prose from "@dqc/ui/Prose";
import { SortableList } from "@dqc/ui/SortableList";
import { useToast } from "@dqc/ui/Toast";
import { ClientOnly } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { PublishingHeader } from "@/components/publishing/PublishingHeader";
import { usePublishActions } from "@/components/publishing/usePublishActions";
import {
  useCreateMediaViewStore,
  useRichTextMediaMapFor,
} from "@/components/rich-text/mediaViewStore";
import { RichTextEditor } from "@/components/rich-text/RichTextEditor";
import { RichTextShortcuts } from "@/components/rich-text/RichTextShortcuts";
import {
  useSaveShortcut,
  useUnsavedChangesGuard,
} from "@/components/rich-text/useRichTextDocument";
import {
  newPageBlock,
  PAGE_BLOCK_DESCRIPTIONS,
  PAGE_BLOCK_LABELS,
  PAGE_BLOCK_TYPES,
  PAGE_MAX_BLOCKS,
  type PageBlock,
  type PageBlockType,
  type PageContent,
  type PageData,
  pageBlockSummary,
  pageContentSchema,
} from "@/lib/pages";
import {
  EMPTY_RICH_TEXT_DOCUMENT,
  hasRichTextContent,
  isWithinRichTextLimit,
  type PublishStatus,
  type RichTextDocument,
} from "@/lib/rich-text";
import { ActionsFields } from "./fields/ActionsFields";
import { DatasetTableFields } from "./fields/DatasetTableFields";
import { DefinitionFields } from "./fields/DefinitionFields";
import { LedeFields } from "./fields/LedeFields";
import { LinkRibbonFields } from "./fields/LinkRibbonFields";
import { ProjectListFields } from "./fields/ProjectListFields";
import { RichTextFields } from "./fields/RichTextFields";
import { TeamListFields } from "./fields/TeamListFields";
import type { BlockFieldsProps } from "./fields/types";
import { PageBlockItem } from "./PageBlockItem";
import { PageBlocks } from "./PageBlocks";

function BlockFields(props: BlockFieldsProps<PageBlock>) {
  const { block } = props;
  switch (block.type) {
    case "lede":
      return <LedeFields {...props} block={block} />;
    case "definition":
      return <DefinitionFields {...props} block={block} />;
    case "rich_text":
      return <RichTextFields {...props} block={block} />;
    case "link_ribbon":
      return <LinkRibbonFields {...props} block={block} />;
    case "actions":
      return <ActionsFields {...props} block={block} />;
    case "project_list":
      return <ProjectListFields {...props} block={block} />;
    case "team_list":
      return <TeamListFields {...props} block={block} />;
    case "dataset_table":
      return <DatasetTableFields {...props} block={block} />;
  }
}

const replace_block = (blocks: PageBlock[], block: PageBlock) =>
  blocks.map((current) => (current.id === block.id ? block : current));

/** What the editor saves: its blocks, and its write-up if it has one. */
export interface PageDraft {
  content: PageContent;
  /** Null for a page that's only blocks. */
  write_up: RichTextDocument | null;
}

interface WriteUpOptions {
  /** The saved draft's write-up; read once, on mount. */
  initial_content: RichTextDocument | null;
  /** Accessible name for the writing area. */
  label: string;
  placeholder: string;
}

interface PageEditorProps {
  /** The page's title, for the heading and the preview. */
  title: string;
  /** Shown under the status line, e.g. the page's path. */
  details?: ReactNode;
  /** Text written above the blocks, which opens the page: a project's write-up. */
  write_up?: WriteUpOptions;
  /** The saved draft's blocks; read once, on mount. */
  initial_blocks: PageBlock[];
  /** The kinds of block "Add block" offers; every kind by default. */
  block_types?: readonly PageBlockType[];
  /** Controlled: update it with each status `on_status_change` reports. */
  status: PublishStatus;
  on_status_change: (status: PublishStatus) => void;
  /** What the preview's blocks need (the team, the bios' images, the datasets). */
  preview_data: PageData;
  save_draft: (draft: PageDraft) => Promise<PublishStatus>;
  publish: (draft: PageDraft) => Promise<PublishStatus>;
  /** Omit for a page that can't be taken down (one with its own route). */
  unpublish?: () => Promise<PublishStatus>;
  /** Asked before unpublishing. */
  unpublish_confirmation?: { title: string; description: string };
  /** Extra buttons after Publish, e.g. Details or a link to the live page. */
  actions?: ReactNode;
}

export function PageEditor({
  title,
  details,
  write_up: write_up_options,
  initial_blocks,
  block_types = PAGE_BLOCK_TYPES,
  status,
  on_status_change,
  preview_data,
  save_draft,
  publish,
  unpublish,
  unpublish_confirmation,
  actions: extra_actions,
}: PageEditorProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [blocks, set_blocks] = useState(initial_blocks);
  // What's saved, to tell whether there are changes. A text block's first
  // report replaces its entry here too (see on_normalize).
  const [saved, set_saved] = useState(initial_blocks);
  // The write-up, and what's saved of it, likewise; null without one.
  const [write_up, set_write_up] = useState(() =>
    write_up_options
      ? (write_up_options.initial_content ?? EMPTY_RICH_TEXT_DOCUMENT)
      : null,
  );
  const [saved_write_up, set_saved_write_up] = useState(write_up);
  const has_write_up_reported = useRef(false);
  const write_up_heading = useId();
  const blocks_heading = useId();
  const [open_ids, set_open_ids] = useState<ReadonlySet<string>>(new Set());
  const [reveal_errors, set_reveal_errors] = useState(0);
  const [is_previewing, set_is_previewing] = useState(false);
  const scroll_to = useRef<string | null>(null);
  // Shared by every text block and the preview, so images load once.
  const media_store = useCreateMediaViewStore();
  const publishing = usePublishActions({
    noun: "page",
    on_status_change,
    save_draft,
    publish,
    unpublish,
    unpublish_confirmation,
  });

  const is_dirty = useMemo(
    () =>
      JSON.stringify(blocks) !== JSON.stringify(saved) ||
      (write_up !== saved_write_up &&
        JSON.stringify(write_up) !== JSON.stringify(saved_write_up)),
    [blocks, saved, write_up, saved_write_up],
  );

  const on_change = useCallback((block: PageBlock) => {
    set_blocks((current) => replace_block(current, block));
  }, []);
  const on_normalize = useCallback((block: PageBlock) => {
    set_blocks((current) => replace_block(current, block));
    set_saved((current) => replace_block(current, block));
  }, []);
  // Stable, as the editor needs. Its first report is the loaded write-up in
  // its own JSON, which isn't an edit, so it's what's saved too.
  const on_write_up_change = useCallback((document: RichTextDocument) => {
    set_write_up(document);
    if (has_write_up_reported.current) return;
    has_write_up_reported.current = true;
    set_saved_write_up(document);
  }, []);

  const set_open = (id: string, is_open: boolean) =>
    set_open_ids((current) => {
      const next = new Set(current);
      if (is_open) next.add(id);
      else next.delete(id);
      return next;
    });

  const add_block = (type: PageBlockType) => {
    const block = newPageBlock(type);
    set_blocks((current) => [...current, block]);
    set_open(block.id, true);
    scroll_to.current = block.id;
  };

  useEffect(() => {
    if (!scroll_to.current) return;
    document
      .getElementById(`block-${scroll_to.current}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
    scroll_to.current = null;
  });

  const remove_block = async (block: PageBlock) => {
    const label = PAGE_BLOCK_LABELS[block.type];
    const summary = pageBlockSummary(block);
    const confirmed = await confirm({
      title: `Remove this ${label.toLowerCase()} block?`,
      description:
        (summary ? `“${summary}” comes off the draft. ` : "") +
        "The live page doesn't change until you publish.",
      confirm_label: "Remove",
      is_destructive: true,
    });
    if (!confirmed) return;
    set_blocks((current) => current.filter(({ id }) => id !== block.id));
  };

  const write = async (action: "save" | "publish") => {
    if (publishing.pending) return;
    if (action === "save" && !is_dirty) return;
    if (
      action === "publish" &&
      blocks.length === 0 &&
      !hasRichTextContent(write_up)
    ) {
      toast.danger({
        title: "Nothing to publish yet",
        description: write_up
          ? "Write something or add a block first."
          : "Add a block first.",
      });
      return;
    }
    if (write_up && !isWithinRichTextLimit(JSON.stringify(write_up))) {
      toast.danger({
        title: "The write-up is too large to save",
        description:
          "Trim it down (long code blocks add up quickly) and try again.",
      });
      return;
    }
    const content = { blocks };
    const parsed = pageContentSchema.safeParse(content);
    if (!parsed.success) {
      const [issue] = parsed.error.issues;
      const block =
        issue.path[0] === "blocks" && typeof issue.path[1] === "number"
          ? blocks[issue.path[1]]
          : undefined;
      if (block) {
        // Open it and have its fields show what's wrong.
        set_open(block.id, true);
        set_reveal_errors((count) => count + 1);
        scroll_to.current = block.id;
      }
      toast.danger({
        title: block
          ? `Check the ${PAGE_BLOCK_LABELS[block.type].toLowerCase()} block`
          : "This page can't be saved yet",
        description: issue.message,
      });
      return;
    }
    if (await publishing.write(action, { content: parsed.data, write_up })) {
      set_saved(blocks);
      set_saved_write_up(write_up);
    }
  };

  useSaveShortcut(() => void write("save"));
  useUnsavedChangesGuard(is_dirty);

  // The preview's images: the text blocks' from the editors' store, the
  // bios' from the server. Only looked up while previewing.
  const preview_documents = useMemo(
    () =>
      is_previewing
        ? [
            ...(write_up ? [write_up] : []),
            ...blocks.flatMap((block) =>
              block.type === "rich_text" ? [block.content] : [],
            ),
          ]
        : [],
    [is_previewing, write_up, blocks],
  );
  const draft_media = useRichTextMediaMapFor(media_store, preview_documents);
  const preview = useMemo(
    () => ({
      ...preview_data,
      media: { ...preview_data.media, ...draft_media },
    }),
    [preview_data, draft_media],
  );

  return (
    <>
      <PublishingHeader
        title={title}
        details={details}
        status={status}
        is_dirty={is_dirty}
        pending={publishing.pending}
        is_previewing={is_previewing}
        on_preview_toggle={() => set_is_previewing((previewing) => !previewing)}
        on_save={() => write("save")}
        on_publish={() => write("publish")}
        on_unpublish={publishing.take_down}
        actions={extra_actions}
      />
      {/* Hidden, not unmounted, while previewing so undo history survives. */}
      {write_up_options && (
        <section
          aria-labelledby={write_up_heading}
          hidden={is_previewing}
          className="flex flex-col gap-2"
        >
          <h3 id={write_up_heading} className="text-lg font-bold">
            Write-up
          </h3>
          <ClientOnly
            fallback={
              <div
                aria-hidden
                className="min-h-[27rem] animate-pulse border border-neutral-700"
              />
            }
          >
            <RichTextEditor
              initial_content={write_up_options.initial_content}
              on_change={on_write_up_change}
              label={write_up_options.label}
              placeholder={write_up_options.placeholder}
              media_store={media_store}
            />
          </ClientOnly>
          <RichTextShortcuts />
        </section>
      )}
      <section
        aria-label={write_up_options ? undefined : "Blocks"}
        aria-labelledby={write_up_options ? blocks_heading : undefined}
        hidden={is_previewing}
        className="flex flex-col gap-4"
      >
        {write_up_options && (
          <div>
            <h3 id={blocks_heading} className="text-lg font-bold">
              Blocks
            </h3>
            <p className="text-sm text-neutral-300">
              Shown below the write-up, e.g. a table from the data platform.
            </p>
          </div>
        )}
        <SortableList
          items={blocks}
          item_label={(block) => {
            const summary = pageBlockSummary(block);
            const label = PAGE_BLOCK_LABELS[block.type];
            return summary ? `${label} “${summary}”` : label;
          }}
          on_reorder={async (items) => set_blocks(items)}
          render_item={(block, drag_handle) => (
            <PageBlockItem
              block={block}
              drag_handle={drag_handle}
              is_open={open_ids.has(block.id)}
              on_toggle={() => set_open(block.id, !open_ids.has(block.id))}
              on_remove={() => void remove_block(block)}
            >
              <BlockFields
                block={block}
                on_change={on_change}
                on_normalize={on_normalize}
                reveal_errors={reveal_errors}
                media_store={media_store}
                preview_data={preview_data}
              />
            </PageBlockItem>
          )}
        />
        {blocks.length === 0 && (
          <p className="text-neutral-300 italic">
            {write_up_options
              ? "No blocks yet."
              : "No blocks yet. Add one to start building the page."}
          </p>
        )}
        <div>
          <Dropdown.Root>
            <Dropdown.Trigger disabled={blocks.length >= PAGE_MAX_BLOCKS}>
              <PlusIcon strokeWidth={1.5} size={16} aria-hidden />
              Add block
            </Dropdown.Trigger>
            <Dropdown.Content className="gap-1!">
              {block_types.map((type) => (
                <Dropdown.Item
                  key={type}
                  as="button"
                  className="h-auto! flex-col items-start! gap-0! py-1 whitespace-normal"
                  onClick={() => add_block(type)}
                >
                  <span>{PAGE_BLOCK_LABELS[type]}</span>
                  <span className="text-xs font-normal opacity-80">
                    {PAGE_BLOCK_DESCRIPTIONS[type]}
                  </span>
                </Dropdown.Item>
              ))}
            </Dropdown.Content>
          </Dropdown.Root>
        </div>
        <p className="text-sm opacity-80">
          Drag a block by its handle, or focus the handle and use the arrow
          keys, to move it. Changes stay in the draft until you publish;
          ⌘/Ctrl+S saves the draft.
        </p>
      </section>
      {is_previewing && (
        <section
          aria-label="Preview"
          className="border border-dashed border-neutral-700 p-4"
        >
          <Prose>
            <PageBlocks
              title={title}
              write_up={write_up ?? undefined}
              blocks={blocks}
              data={preview}
            />
          </Prose>
        </section>
      )}
    </>
  );
}
