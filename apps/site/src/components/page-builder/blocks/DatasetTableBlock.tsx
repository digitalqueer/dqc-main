import { datasetIdSchema } from "@dqc/data-contract";
import Button, { buttonVariants } from "@dqc/ui/Button";
import { DatasetTable, UpdatedDate } from "@dqc/ui/DatasetTable";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
} from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type DatasetTable as DatasetTablePage,
  datasetTableKey,
  formatCount,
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
  initial: DatasetTablePage | null | undefined;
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
        <DatasetTable
          columns={table.columns}
          rows={table.rows}
          caption={`${name}, page ${table.page} of ${table.pageCount}`}
          page={table.page}
          total={table.total}
          is_loading={is_loading}
        />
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
        // Spaced as the paragraph it used to be: prose gives one 1.25em below.
        <div className="not-prose mt-2 mb-[1.25em] flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
          <p className="text-neutral-400">
            {sourceNote(table.dataset)}
            {table.dataset.updatedAt && (
              <>
                {" "}
                Updated <UpdatedDate value={table.dataset.updatedAt} />.
              </>
            )}
          </p>
          {/* Only a public dataset has a page there that anyone can open. */}
          {table.dataset.publicUrl && (
            <a
              href={table.dataset.publicUrl}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ size: "sm" })}
            >
              View on DQC's data platform
              <ExternalLinkIcon aria-hidden size={14} strokeWidth={1.5} />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Where the rows come from. When the button to the dataset's page on the
 * data platform is beside it, that says where it's kept.
 */
function sourceNote({ source, publicUrl }: DatasetTablePage["dataset"]) {
  if (!source) return "From DQC's data platform.";
  return publicUrl
    ? `From ${source}.`
    : `From ${source}, on DQC's data platform.`;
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
