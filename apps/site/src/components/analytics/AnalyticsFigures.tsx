import { DatatypeSparkline } from "@dqc/ui/Datatype";
import { cn } from "@dqc/ui/utils";
import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from "lucide-react";
import {
  ANALYTICS_PERIODS,
  type AnalyticsReport,
  change,
  formatCount,
  formatDuration,
  formatPercent,
} from "@/lib/analytics";

interface Figure {
  label: string;
  value: string;
  change: ReturnType<typeof change>;
  /** Whether a rise is good news (it isn't for the bounce rate). */
  up_is_good: boolean;
  /**
   * Per day or month, oldest first, for the trend line. A rate is null for a
   * day nobody visited: there's no rate then, not a zero one.
   */
  trend: (number | null)[];
  format: (value: number) => string;
}

/**
 * The period's headline figures, each with how it moved from the period
 * before and its trend across the period.
 */
export function AnalyticsFigures({ report }: { report: AnalyticsReport }) {
  const { totals, previous, buckets } = report;
  const period = ANALYTICS_PERIODS[report.period];
  // A rate needs visits: with none, there's no bounce rate or visit length
  // (Plausible gives 0), so none to show or compare.
  const rates = totals.visitors > 0;
  const rates_before = rates && previous && previous.visitors > 0;
  const figures: Figure[] = [
    {
      label: "Visitors",
      value: formatCount(totals.visitors),
      change: change(totals.visitors, previous?.visitors, "percent"),
      up_is_good: true,
      trend: buckets.map(({ visitors }) => visitors),
      format: formatCount,
    },
    {
      label: "Pageviews",
      value: formatCount(totals.pageviews),
      change: change(totals.pageviews, previous?.pageviews, "percent"),
      up_is_good: true,
      trend: buckets.map(({ pageviews }) => pageviews),
      format: formatCount,
    },
    {
      label: "Bounce rate",
      value: rates ? formatPercent(totals.bounceRate) : "—",
      change: rates_before
        ? change(totals.bounceRate, previous.bounceRate, "points")
        : null,
      up_is_good: false,
      trend: buckets.map(({ visitors, bounceRate }) =>
        visitors > 0 ? bounceRate : null,
      ),
      format: formatPercent,
    },
    {
      label: "Visit duration",
      value: rates ? formatDuration(totals.visitDuration) : "—",
      change: rates_before
        ? change(totals.visitDuration, previous.visitDuration, "percent")
        : null,
      up_is_good: true,
      trend: buckets.map(({ visitors, visitDuration }) =>
        visitors > 0 ? visitDuration : null,
      ),
      format: formatDuration,
    },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {figures.map((figure) => {
        const moved = figure.change;
        const Icon = !moved?.value
          ? MinusIcon
          : moved.value > 0
            ? ArrowUpRightIcon
            : ArrowDownRightIcon;
        const good = moved && moved.value > 0 === figure.up_is_good;
        return (
          <div
            key={figure.label}
            className="flex min-w-0 flex-col gap-1 border border-neutral-700 p-3"
          >
            <dt className="text-sm text-neutral-300">{figure.label}</dt>
            <dd className="text-2xl font-semibold">{figure.value}</dd>
            <dd className="flex flex-wrap items-center gap-x-1 text-xs">
              {moved ? (
                <>
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 font-semibold",
                      moved.value === 0
                        ? "text-neutral-300"
                        : good
                          ? "text-emerald-300"
                          : "text-rose-300",
                    )}
                  >
                    <Icon size={14} strokeWidth={2} aria-hidden />
                    {moved.label}
                  </span>
                  <span className="text-neutral-400">vs {period.previous}</span>
                </>
              ) : (
                <span className="text-neutral-400">
                  {previous
                    ? `No visits to compare with the ${period.previous}`
                    : `The ${period.previous} didn't load`}
                </span>
              )}
            </dd>
            <dd className="mt-1">
              <DatatypeSparkline
                values={figure.trend}
                label={trendLabel(figure, period.bucket)}
                className="text-neutral-400"
              />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function trendLabel(figure: Figure, bucket: "day" | "month") {
  const known = figure.trend.filter((value) => value !== null);
  if (known.length === 0) return `${figure.label} per ${bucket}: none`;
  const { format } = figure;
  return `${figure.label} per ${bucket}: from ${format(known[0])} to ${format(known[known.length - 1])}, highest ${format(Math.max(...known))}`;
}
