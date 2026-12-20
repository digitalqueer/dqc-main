import type { ColumnType, Dataset } from "@dqc/data-contract";
import { buttonVariants } from "@dqc/ui/Button";
import { DatasetTable, UpdatedDate } from "@dqc/ui/DatasetTable";
import Main from "@dqc/ui/Main";
import Prose from "@dqc/ui/Prose";
import { cn } from "@dqc/ui/utils";
import {
  createFileRoute,
  redirect,
  stripSearchParams,
  Link as TanstackLink,
  useLocation,
  useRouterState,
} from "@tanstack/react-router";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  DownloadIcon,
  LogInIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { pageTitle } from "@/lib/app";
import { datasetCsvPath, datasetSearchSchema } from "@/lib/datasets";
import { getPublicDatasetPage } from "@/server/functions/datasets.functions";

// A public dataset, for anyone: what it is, its rows a page at a time
// (?page=), and its columns. Anyone signed in can download it as a CSV file.
export const Route = createFileRoute("/datasets/$datasetId/")({
  validateSearch: datasetSearchSchema,
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: async ({ params, deps }) => {
    const data = await getPublicDatasetPage({
      data: { id: params.datasetId, page: deps.page },
    });
    // Past the last page (an old link, or a typo): the last page instead.
    const last = Math.max(data.pageCount, 1);
    if (data.page > last) {
      throw redirect({
        to: "/datasets/$datasetId",
        params,
        search: { page: last },
        replace: true,
      });
    }
    return data;
  },
  staticData: { breadcrumb: Breadcrumb },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: pageTitle(loaderData.dataset.name) },
          { name: "description", content: loaderData.dataset.description },
        ]
      : [{ title: pageTitle("Dataset") }],
  }),
  component: RouteComponent,
});

function Breadcrumb(): string {
  return Route.useLoaderData().dataset.name;
}

const NUMBER = new Intl.NumberFormat("en-US");
const rowCount = (count: number) =>
  `${NUMBER.format(count)} ${count === 1 ? "row" : "rows"}`;

function RouteComponent() {
  const { dataset, page, pageCount, rows, can_download } =
    Route.useLoaderData();
  const is_loading = useRouterState({ select: (state) => state.isLoading });
  const table = useRef<HTMLDivElement>(null);

  // Back to the top of the table after paging from the bottom of it.
  const shown_page = useRef(page);
  useEffect(() => {
    if (shown_page.current === page) return;
    shown_page.current = page;
    const top = table.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) table.current?.scrollIntoView({ block: "start" });
  }, [page]);

  return (
    <Main>
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold">{dataset.name}</h2>
        <p className="text-neutral-300">{dataset.description}</p>
        <p className="text-sm text-neutral-400">
          {dataset.source && <>From {dataset.source} · </>}
          {rowCount(dataset.rowCount)}
          {dataset.updatedAt && (
            <>
              {" "}
              · Updated <UpdatedDate value={dataset.updatedAt} />
            </>
          )}
        </p>
      </section>

      <Download dataset={dataset} can_download={can_download} />

      <div ref={table} className="flex scroll-mt-16 flex-col gap-3">
        <Prose>
          <DatasetTable
            columns={dataset.columns}
            rows={rows}
            caption={`${dataset.name}, page ${page} of ${Math.max(pageCount, 1)}`}
            page={page}
            total={dataset.rowCount}
            is_loading={is_loading}
          />
        </Prose>
        <Pager
          name={dataset.name}
          page={page}
          page_count={pageCount}
          total={dataset.rowCount}
          is_loading={is_loading}
        />
      </div>

      <Columns columns={dataset.columns} />
    </Main>
  );
}

/**
 * The CSV file, for anyone signed in. Anyone else gets a way to sign in,
 * which comes back to this page.
 */
function Download({
  dataset,
  can_download,
}: {
  dataset: Dataset;
  can_download: boolean;
}) {
  const here = useLocation({ select: (location) => location.href });

  return (
    <section
      aria-label="Download"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border border-neutral-700 p-3"
    >
      {can_download ? (
        <>
          <a
            href={datasetCsvPath(dataset.id)}
            download
            className={buttonVariants()}
          >
            <DownloadIcon aria-hidden strokeWidth={1.5} size={16} />
            Download CSV
          </a>
          <p className="text-sm text-neutral-300">
            Every row and column: {rowCount(dataset.rowCount)}.
          </p>
        </>
      ) : (
        <>
          <TanstackLink
            to="/login"
            search={{ redirect: here }}
            className={buttonVariants()}
          >
            <LogInIcon aria-hidden strokeWidth={1.5} size={16} />
            Sign In to Download
          </TanstackLink>
          <p className="text-sm text-neutral-300">
            Sign in to download the whole dataset as a CSV file.
          </p>
        </>
      )}
    </section>
  );
}

/** Where the rows are, and links to the others. */
function Pager({
  name,
  page,
  page_count,
  total,
  is_loading,
}: {
  name: string;
  page: number;
  page_count: number;
  total: number;
  is_loading: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
      <p aria-live="polite" className="text-neutral-300">
        {is_loading
          ? "Loading…"
          : total === 0
            ? "No rows yet"
            : `Page ${NUMBER.format(page)} of ${NUMBER.format(page_count)} · ${rowCount(total)}`}
      </p>
      {page_count > 1 && (
        <nav aria-label={`${name}: pages`} className="flex flex-wrap gap-2">
          <PageLink to={1} is_available={page > 1} label="First page">
            <ChevronsLeftIcon aria-hidden size={16} strokeWidth={1.5} />
          </PageLink>
          <PageLink to={page - 1} is_available={page > 1}>
            <ChevronLeftIcon aria-hidden size={16} strokeWidth={1.5} />
            Previous
          </PageLink>
          <PageLink to={page + 1} is_available={page < page_count}>
            Next
            <ChevronRightIcon aria-hidden size={16} strokeWidth={1.5} />
          </PageLink>
          <PageLink
            to={page_count}
            is_available={page < page_count}
            label="Last page"
          >
            <ChevronsRightIcon aria-hidden size={16} strokeWidth={1.5} />
          </PageLink>
        </nav>
      )}
    </div>
  );
}

/**
 * A link to another page of rows. When there's nowhere to go (Next on the
 * last page), it's aria-disabled rather than gone, so it keeps focus: Next,
 * pressed on the page before the last, is still there on the last.
 */
function PageLink({
  to,
  is_available,
  label,
  children,
}: {
  to: number;
  is_available: boolean;
  /** For an icon-only link. */
  label?: string;
  children: ReactNode;
}) {
  return (
    <TanstackLink
      from={Route.fullPath}
      to="."
      search={{ page: Math.max(1, to) }}
      // The table, not the whole page, goes back to the top (see above).
      resetScroll={false}
      preload={is_available ? "intent" : false}
      aria-disabled={!is_available}
      aria-label={label}
      title={label}
      onClick={(event) => {
        if (!is_available) event.preventDefault();
      }}
      className={cn(
        buttonVariants({ size: "sm" }),
        "aria-disabled:pointer-events-none aria-disabled:opacity-50",
      )}
    >
      {children}
    </TanstackLink>
  );
}

const COLUMN_TYPES: Record<ColumnType, string> = {
  text: "Text",
  number: "Number",
  date: "Date",
  url: "Link",
  list: "List",
};

/** What each column holds, for anyone reading the table or the file. */
function Columns({ columns }: { columns: Dataset["columns"] }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-xl font-semibold">Columns</h3>
      <p className="text-sm text-neutral-300">
        In the CSV file, the header row has these names, dates are written
        YYYY-MM-DD, and a list's items are separated by semicolons.
      </p>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
        {columns.map((column) => (
          <div key={column.key} className="contents">
            <dt className="font-medium">{column.label}</dt>
            <dd className="mb-2 text-neutral-300 sm:mb-0">
              {COLUMN_TYPES[column.type]}
              {column.description && <> · {column.description}</>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
