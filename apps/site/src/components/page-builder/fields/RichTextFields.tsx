import { ClientOnly } from "@tanstack/react-router";
import { useCallback, useEffect, useRef } from "react";
import { RichTextEditor } from "@/components/rich-text/RichTextEditor";
import type { PageBlockOf } from "@/lib/pages";
import type { RichTextDocument } from "@/lib/rich-text";
import type { BlockFieldsProps } from "./types";

type RichTextBlock = PageBlockOf<"rich_text">;

export function RichTextFields({
  block,
  on_change,
  on_normalize,
  media_store,
}: BlockFieldsProps<RichTextBlock>) {
  // The editor needs a stable callback (it reports again whenever it gets a
  // new one), so the latest props are read through refs.
  const latest = useRef({ block, on_change, on_normalize });
  useEffect(() => {
    latest.current = { block, on_change, on_normalize };
  });
  const has_reported = useRef(false);

  const handle_change = useCallback((content: RichTextDocument) => {
    const { block, on_change, on_normalize } = latest.current;
    // The first report is the loaded content, as the editor serializes it.
    const report = has_reported.current ? on_change : on_normalize;
    has_reported.current = true;
    report({ ...block, content });
  }, []);

  return (
    <ClientOnly
      fallback={
        <div
          aria-hidden
          className="min-h-[27rem] animate-pulse border border-neutral-700"
        />
      }
    >
      <RichTextEditor
        initial_content={block.content}
        on_change={handle_change}
        label="Text"
        placeholder="Start writing…"
        media_store={media_store}
      />
    </ClientOnly>
  );
}
