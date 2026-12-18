import { datasetIdSchema } from "@dqc/data-contract";
import Button from "@dqc/ui/Button";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
} from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  type DatasetTable,
  datasetTableKey,
  type FormattedCell,
  formatCell,
  formatCount,
  formatDate,
} from "@/lib/dataset-tables";
import type { PageBlockOf, PageData } from "@/lib/pages";
import {
  getDatasetTablePage,
  previewDatasetTable,
} from "@/server/functions/dataset-tables.functions";

type Block = PageBlockOf<"dataset_table">;

const COULDNT_LOAD = "The table couldn't load. Try again in a minute.";

/**
 * A dataset from the data platform as a table, a page at a time. The first
 * page comes with the page's data; the others load when asked for. On a
 * published page they load by its `path` (only what's published can be read
 * that way); without one, in the editor's preview, they load as edited.
 */
export function DatasetTableBlock({
  block,
  data,
  path,
}: {
  block: Block;
  data: PageData;
  path?: string;
}) {
  const heading = block.heading.trim();
  const key = datasetTableKey(block);
  const initial = data.datasets.tables[block.id];

  return (
    <>
      {heading && <h3>{heading}</h3>}
      {datasetIdSchema.safeParse(block.dataset).success ? (
        // A new key (the dataset, its columns or page size changed in the
        // editor) starts over at page 1.
        <TablePages
          key={key}
          block={block}
          label={heading}
          initial={
            initial === null || initial?.key === key ? initial : undefined
          }
          problem={data.datasets.problem}
          path={path}
        />
      ) : (
        <p className="text-neutral-300 italic">
          Pick a dataset to show it here.
        </p>
      )}
    </>
  );
}

interface TablePagesProps {
  block: Block;
  /** The block's heading, or blank for the dataset's name. */
  label: string;
  /** The first page; null if it couldn't load, undefined if it hasn't yet. */
  initial: DatasetTable | null | undefined;
  /** Why it couldn't, if the editor knows (public pages don't). */
  problem: string | null;
  path: string | undefined;
}

function TablePages({ block, label, initial, problem, path }: TablePagesProps) {
  const [table, set_table] = useState(initial ?? null);
  const [is_loading, set_is_loading] = useState(initial === undefined);
  const [error, set_error] = useState(
    initial === null ? (problem ?? COULDNT_LOAD) : null,
  );
  const container = useRef<HTMLDivElement>(null);
  const latest_request = useRef(0);
  const caption_id = useId();

  const go_to = useCallback(
    async (page: number) => {
      const request = ++latest_request.current;
      set_is_loading(true);
      try {
        const next = path
          ? await getDatasetTablePage({
              data: { path, block_id: block.id, page },
            })
          : await previewDatasetTable({
              data: {
                dataset: block.dataset,
                columns: block.columns,
                pageSize: block.pageSize,
                page,
              },
            });
        if (request !== latest_request.current) return;
        set_table(next);
        set_error(null);
        // Back to the top of the table, if it's scrolled out of view.
        const top = container.current?.getBoundingClientRect().top ?? 0;
        if (top < 0) container.current?.scrollIntoView({ block: "start" });
      } catch (caught) {
        if (request !== latest_request.current) return;
        set_error(
          caught instanceof Error && caught.message
            ? caught.message
            : COULDNT_LOAD,
        );
      } finally {
        if (request === latest_request.current) set_is_loading(false);
      }
    },
    [block, path],
  );

  // The first page, when it didn't come with the page (a block added or
  // changed in the editor). Once: later pages load when asked for.
  const started = useRef(false);
  useEffect(() => {
    if (initial !== undefined || started.current) return;
    started.current = true;
    void go_to(1);
  }, [initial, go_to]);

  const name = label || table?.dataset.name || "Table";
  const can_go_back = !!table && table.page > 1;
  const can_go_on = !!table && table.page < table.pageCount;

  return (
    <div ref={container} className="scroll-mt-4">
      {table && (
        <section
          aria-labelledby={caption_id}
          aria-busy={is_loading}
          // Focusable, so the table can be scrolled sideways with the keyboard.
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region
          tabIndex={0}
          // Relative, so the cells' screen-reader text (absolutely positioned)
          // scrolls with the table: otherwise it sits past the table's edge,
          // outside this box, and the whole page scrolls sideways to reach it.
          className={`relative overflow-x-auto transition-opacity ${is_loading ? "opacity-60" : ""}`}
        >
          <table className="my-0! w-full">
            <caption id={caption_id} className="sr-only">
              {name}, page {table.page} of {table.pageCount}
            </caption>
            <thead>
              <tr>
                {table.columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className="whitespace-nowrap"
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.length === 0 ? (
                <tr>
                  <td colSpan={table.columns.length} className="italic">
                    {table.total === 0
                      ? "No rows yet."
                      : "There's nothing on this page."}
                  </td>
                </tr>
              ) : (
                table.rows.map((row, index) => (
                  // Rows have no id of their own; a page's are replaced whole,
                  // and its cells start over (e.g. long text, closed again).
                  // biome-ignore lint/suspicious/noArrayIndexKey: see above
                  <tr key={`${table.page}:${index}`}>
                    {table.columns.map((column, column_index) => {
                      const cell = formatCell(column, row[column.key]);
                      const width = cellWidth(cell);
                      // The first column names the row (e.g. the bill), so
                      // screen readers say it with each of the row's cells.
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
      )}

      <div className="not-prose mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <p aria-live="polite" className="text-neutral-300">
          {is_loading
            ? "Loading…"
            : table
              ? `Page ${formatCount(table.page)} of ${formatCount(table.pageCount)} · ${formatCount(table.total)} ${table.total === 1 ? "row" : "rows"}`
              : null}
        </p>
        {table && table.pageCount > 1 && (
          <nav aria-label={`${name}: pages`} className="flex gap-2">
            <PagerButton
              is_available={can_go_back && !is_loading}
              on_click={() => void go_to(table.page - 1)}
            >
              <ChevronLeftIcon aria-hidden size={16} strokeWidth={1.5} />
              Previous
            </PagerButton>
            <PagerButton
              is_available={can_go_on && !is_loading}
              on_click={() => void go_to(table.page + 1)}
            >
              Next
              <ChevronRightIcon aria-hidden size={16} strokeWidth={1.5} />
            </PagerButton>
          </nav>
        )}
      </div>

      {error && !is_loading && (
        <div
          role="alert"
          className="not-prose mt-2 flex flex-wrap items-center gap-2 text-sm text-rose-200"
        >
          <p>{error}</p>
          <Button size="sm" onClick={() => void go_to(table?.page ?? 1)}>
            Try again
          </Button>
        </div>
      )}

      {table && (
        <p className="mt-2! text-sm text-neutral-400">
          {table.dataset.source
            ? `From ${table.dataset.source}, on DQC's data platform.`
            : "From DQC's data platform."}
          {table.dataset.updatedAt && (
            <>
              {" "}
              Updated <UpdatedDate value={table.dataset.updatedAt} />.
            </>
          )}
        </p>
      )}
    </div>
  );
}

/**
 * Previous or Next. When it can't be used, it's aria-disabled rather than
 * disabled, so it keeps focus: a disabled button drops it, e.g. Next while
 * the page loads, or on reaching the last page.
 */
function PagerButton({
  is_available,
  on_click,
  children,
}: {
  is_available: boolean;
  on_click: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      size="sm"
      aria-disabled={!is_available}
      className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
      onClick={() => {
        if (is_available) on_click();
      }}
    >
      {children}
    </Button>
  );
}

// No time zone: the reader's own, once the page is running in their browser.
const local_date_format = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
});

/**
 * When the dataset last changed: a moment, so it's the reader's own date
 * (unlike a row's dates, which are calendar dates). The server, which doesn't
 * know their time zone, renders it in UTC; it changes after hydration.
 */
function UpdatedDate({ value }: { value: string }) {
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
