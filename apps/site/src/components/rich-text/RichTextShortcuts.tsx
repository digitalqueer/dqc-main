/** What the rich-text editor understands as you type, shown under it. */
export function RichTextShortcuts() {
  return (
    <p className="text-sm opacity-80">
      Markdown shortcuts work as you type: <code>##</code> heading,{" "}
      <code>###</code> subheading, <code>-</code> or <code>1.</code> list,{" "}
      <code>&gt;</code> quote, <code>```</code> code block,{" "}
      <code>**bold**</code>, <code>*italic*</code>, <code>`code`</code>. Press
      ⌘/Ctrl+K to add a link and ⌘/Ctrl+S to save the draft. The image button
      adds an image from the media library.
    </p>
  );
}
