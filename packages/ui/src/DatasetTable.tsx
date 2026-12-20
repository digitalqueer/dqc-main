// A page of a dataset's rows as a table, and how its cells read: the data
// platform's datasets (see @dqc/data-contract), on the site's Table blocks
// and the data platform's own dataset pages. Paging is up to the page: this
// renders the rows it's given. The typography plugin styles it, so render it
// inside <Prose>.
import type { CellValue, DatasetColumn, DatasetRow } from "@dqc/data-contract";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import Button from "./Button";
import { cn } from "./utils";

/** A cell, ready to render: nothing, text, or a link. */
export type FormattedCell =
  | { kind: "empty" }
  | { kind: "text"; text: string }
  | { kind: "link"; href: string; text: string };

// A fixed locale and UTC, so the server and the browser format alike.
const date_format = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const number_format = new Intl.NumberFormat("en-US");

/** "2024-03-04" as "Mar 4, 2024"; anything else as it is. */
export function formatDate(value: string) {
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value,
  );
  return Number.isNaN(date.getTime()) ? value : date_format.format(date);
}

/**
 * How a cell reads: a date as "Mar 4, 2024", a list joined by commas, a
 * number with separators, and a web link as its host and path (only http and
 * https become links). Missing and blank values are empty.
 */
export function formatCell(
  column: DatasetColumn,
  value: CellValue | undefined,
): FormattedCell {
  if (value === null || value === undefined) return { kind: "empty" };
  if (Array.isArray(value)) {
    const items = value.map((item) => item.trim()).filter(Boolean);
    return items.length > 0
      ? { kind: "text", text: items.join(", ") }
      : { kind: "empty" };
  }
  if (typeof value === "number") {
    return { kind: "text", text: number_format.format(value) };
  }
  const text = value.trim();
  if (!text) return { kind: "empty" };
  switch (column.type) {
    case "date":
      return { kind: "text", text: formatDate(text) };
    case "url":
      return linkCell(text);
    default:
      return { kind: "text", text };
  }
}

function linkCell(href: string): FormattedCell {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return { kind: "text", text: href };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { kind: "text", text: href };
  }
  const path = url.pathname === "/" ? "" : url.pathname.replace(/\/$/, "");
  const text = `${url.hostname.replace(/^www\./, "")}${path}`;
  return {
    kind: "link",
    href: url.toString(),
    text: text.length > 40 ? `${text.slice(0, 39)}…` : text,
  };
}

interface DatasetTableProps {
  /** The columns to show, in order. */
  columns: readonly DatasetColumn[];
  /** Each with a value for each of `columns`' keys. */
  rows: readonly DatasetRow[];
  /** For screen readers, e.g. "Bills, page 2 of 8". */
  caption: string;
  /** The page's number: a new page's rows start over (long text closed again). */
  page: number;
  /** Rows in the whole dataset, to say why a page has none. */
  total: number;
  /** While the next page loads: dimmed, and busy to screen readers. */
  is_loading?: boolean;
  className?: string;
}

/**
 * The rows as a table that scrolls sideways when it's wider than its column.
 * The first column names each row (e.g. the bill), so screen readers say it
 * with each of the row's cells.
 */
export function DatasetTable({
  columns,
  rows,
  caption,
  page,
  total,
  is_loading = false,
  className,
}: DatasetTableProps) {
  const caption_id = useId();

  return (
    <section
      aria-labelledby={caption_id}
      aria-busy={is_loading}
      // Focusable, so the table can be scrolled sideways with the keyboard.
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region
      tabIndex={0}
      // Relative, so the cells' screen-reader text (absolutely positioned)
      // scrolls with the table: otherwise it sits past the table's edge,
      // outside this box, and the whole page scrolls sideways to reach it.
      className={cn(
        "relative overflow-x-auto transition-opacity",
        is_loading && "opacity-60",
        className,
      )}
    >
      <table className="my-0! w-full">
        <caption id={caption_id} className="sr-only">
          {caption}
        </caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className="whitespace-nowrap">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="italic">
                {total === 0 ? "No rows yet." : "There's nothing on this page."}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              // Rows have no id of their own; a page's are replaced whole,
              // and its cells start over (e.g. long text, closed again).
              // biome-ignore lint/suspicious/noArrayIndexKey: see above
              <tr key={`${page}:${index}`}>
                {columns.map((column, column_index) => {
                  const cell = formatCell(column, row[column.key]);
                  const width = cellWidth(cell);
                  // Prose pads only a body's tds; this matches them.
                  return column_index === 0 ? (
                    <th
                      key={column.key}
                      scope="row"
                      className={`py-[0.5714286em] pr-[0.5714286em] pl-0 text-left align-baseline font-normal ${width}`}
                    >
                      <Cell cell={cell} />
                    </th>
                  ) : (
                    <td key={column.key} className={width}>
                      <Cell cell={cell} />
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </section>
  );
}

// No time zone: the reader's own, once the page is running in their browser.
const local_date_format = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
});

/**
 * When a dataset last changed (its `updatedAt`): a moment, so it's the
 * reader's own date (unlike a row's dates, which are calendar dates). The
 * server, which doesn't know their time zone, renders it in UTC; it changes
 * after hydration.
 */
export function UpdatedDate({ value }: { value: string }) {
  const [is_hydrated, set_is_hydrated] = useState(false);
  useEffect(() => set_is_hydrated(true), []);
  return (
    <time dateTime={value}>
      {is_hydrated
        ? local_date_format.format(new Date(value))
        : formatDate(value)}
    </time>
  );
}

/** Text longer than this (e.g. a bill's summary) is cut to a few lines. */
const LONG_TEXT_LENGTH = 120;

const isLongText = (cell: FormattedCell) =>
  cell.kind === "text" && cell.text.length > LONG_TEXT_LENGTH;

/**
 * Short values (an id, a state, a date) stay on one line; longer text wraps,
 * but not narrower than 14rem, and long text not narrower than 20rem, so its
 * few lines hold a good part of it. Otherwise a narrow screen squeezes every
 * column before the table scrolls sideways.
 */
function cellWidth(cell: FormattedCell) {
  if (cell.kind === "empty" || cell.text.length <= 24) {
    return "whitespace-nowrap";
  }
  return isLongText(cell) ? "min-w-80" : "min-w-56";
}

/**
 * Long text, cut to three lines so its row stays a few lines tall, with a
 * button for the rest. Screen readers read all of it either way. The button
 * is there while something is cut off: until the browser measures, long text
 * is taken to be, though a wide enough column may fit it.
 */
function LongText({ text }: { text: string }) {
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const [is_open, set_is_open] = useState(false);
  const [is_cut, set_is_cut] = useState(true);

  useEffect(() => {
    const element = ref.current;
    if (!element || is_open) return;
    const measure = () =>
      set_is_cut(element.scrollHeight > element.clientHeight + 1);
    measure();
    // Again whenever its width changes, e.g. the window is resized.
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [is_open]);

  return (
    <>
      <span id={id} ref={ref} className={is_open ? "block" : "line-clamp-3"}>
        {text}
      </span>
      {(is_cut || is_open) && (
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={is_open}
          aria-controls={id}
          className="mt-1 -ml-2 font-normal text-neutral-300"
          onClick={() => set_is_open((open) => !open)}
        >
          {is_open ? "Show less" : "Show more"}
          {is_open ? (
            <ChevronUpIcon aria-hidden size={14} strokeWidth={1.5} />
          ) : (
            <ChevronDownIcon aria-hidden size={14} strokeWidth={1.5} />
          )}
        </Button>
      )}
    </>
  );
}

function Cell({ cell }: { cell: FormattedCell }) {
  switch (cell.kind) {
    case "empty":
      return (
        <>
          <span aria-hidden>—</span>
          <span className="sr-only">None</span>
        </>
      );
    case "text":
      return isLongText(cell) ? <LongText text={cell.text} /> : cell.text;
    case "link":
      return (
        <a href={cell.href} target="_blank" rel="noreferrer">
          {cell.text}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      );
  }
}
