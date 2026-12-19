import { DatatypeBarChart } from "@dqc/ui/Datatype";
import Link from "@dqc/ui/Link";
import Main from "@dqc/ui/Main";
import { cn } from "@dqc/ui/utils";
import {
  createFileRoute,
  stripSearchParams,
  useRouterState,
} from "@tanstack/react-router";
import { ExternalLinkIcon } from "lucide-react";
import { AnalyticsFigures } from "@/components/analytics/AnalyticsFigures";
import { AnalyticsProblem } from "@/components/analytics/AnalyticsProblem";
import { Breakdown } from "@/components/analytics/Breakdown";
import { datatypeFontPreload } from "@/components/analytics/datatype-font";
import {
  ANALYTICS_PERIODS,
  type AnalyticsPeriod,
  type AnalyticsReport,
  analyticsSearchSchema,
  bucketLabels,
  countOf,
  DEFAULT_ANALYTICS_PERIOD,
  formatCount,
  formatRange,
} from "@/lib/analytics";
import { getSite, siteTitle } from "@/lib/site";
import { getAnalytics } from "@/server/functions/analytics.functions";

export const Route = createFileRoute("/_authenticated/dashboard/analytics")({
  staticData: { breadcrumb: "Analytics" },
  validateSearch: analyticsSearchSchema,
  // Keeps the default period out of URLs.
  search: {
    middlewares: [stripSearchParams({ period: DEFAULT_ANALYTICS_PERIOD })],
  },
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getAnalytics({ data: deps }),
  head: () => ({
    meta: [{ title: siteTitle("Analytics") }],
    links: [datatypeFontPreload],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const result = Route.useLoaderData();
  // While another period loads, the last one stays, dimmed.
  const loading = useRouterState({ select: (state) => state.isLoading });
  const { analytics } = getSite();

  return (
    <Main>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="mr-auto flex flex-col gap-1">
          <h2 className="text-2xl font-semibold">Analytics</h2>
          {analytics && (
            <p className="text-sm text-neutral-300">
              {analytics.domain}
              {result.status === "ok" &&
                ` · ${formatRange(result.report.from, result.report.to)}`}
            </p>
          )}
        </div>
        {result.status !== "off" && (
          <Link href={result.url} target="_blank" rel="noreferrer">
            <ExternalLinkIcon strokeWidth={1.5} size={16} aria-hidden />
            <span>
              Open in Plausible<span className="sr-only"> (new tab)</span>
            </span>
          </Link>
        )}
      </header>
      {result.status !== "off" && <PeriodPicker />}
      <div
        aria-busy={loading}
        className={cn(
          "flex flex-col gap-8 transition-opacity",
          loading && "opacity-60",
        )}
      >
        {result.status === "ok" ? (
          <Report report={result.report} />
        ) : (
          <AnalyticsProblem result={result} />
        )}
      </div>
    </Main>
  );
}

function PeriodPicker() {
  return (
    <nav aria-label="Period" className="-mt-4 flex flex-wrap gap-2">
      {Object.entries(ANALYTICS_PERIODS).map(([key, { label }]) => (
        <Link
          key={key}
          to="/dashboard/analytics"
          search={{ period: key as AnalyticsPeriod }}
          resetScroll={false}
          // The link marks itself current (aria-current) only when its
          // search matches exactly: otherwise the default period's, which
          // has none, would match every period.
          activeOptions={{ exact: true }}
          className="aria-[current=page]:bg-white aria-[current=page]:text-zinc-800"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

function Report({ report }: { report: AnalyticsReport }) {
  const { bucket } = ANALYTICS_PERIODS[report.period];
  const range = formatRange(report.from, report.to);
  const breakdown = { total: report.totals.visitors };

  return (
    <>
      <AnalyticsFigures report={report} />
      <section className="flex flex-col gap-3">
        <h3 className="text-lg font-semibold">Visitors per {bucket}</h3>
        {report.totals.visitors > 0 ? (
          <DatatypeBarChart
            key={report.period}
            data={report.buckets.map(({ date, visitors }) => ({
              key: date,
              ...bucketLabels(date, report.period),
              value: visitors,
            }))}
            title={`Visitors per ${bucket}, ${range}`}
            columns={[bucket === "day" ? "Day" : "Month", "Visitors"]}
            format={formatCount}
            describe={(value) => countOf(value, "visitor")}
          />
        ) : (
          <p className="text-neutral-300 italic">No visitors in this period</p>
        )}
      </section>
      <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
        <Breakdown
          title="Top pages"
          name="Page"
          rows={report.pages}
          {...breakdown}
        />
        <Breakdown
          title="Sources"
          name="Source"
          rows={report.sources}
          {...breakdown}
        />
        <Breakdown
          title="Countries"
          name="Country"
          rows={report.countries}
          {...breakdown}
        />
        <Breakdown
          title="Devices"
          name="Device"
          rows={report.devices}
          {...breakdown}
        />
      </div>
    </>
  );
}
