// Client-safe module: the dashboard's Analytics page, shared by the page and
// the server's Plausible client (server/plausible.server.ts). Keep imports
// relative: drizzle-kit may load lib modules through the database schema.
import * as z from "zod";

/**
 * The periods the page offers, by Plausible's name for each, with the time
 * bucket its chart uses.
 */
export const ANALYTICS_PERIODS = {
  "7d": { label: "Last 7 days", bucket: "day", previous: "previous 7 days" },
  "30d": { label: "Last 30 days", bucket: "day", previous: "previous 30 days" },
  "12mo": {
    label: "Last 12 months",
    bucket: "month",
    previous: "previous 12 months",
  },
} as const;

export type AnalyticsPeriod = keyof typeof ANALYTICS_PERIODS;

export const DEFAULT_ANALYTICS_PERIOD: AnalyticsPeriod = "30d";

export const analyticsSearchSchema = z.object({
  period: z
    .enum(Object.keys(ANALYTICS_PERIODS) as [AnalyticsPeriod])
    .default(DEFAULT_ANALYTICS_PERIOD)
    .catch(DEFAULT_ANALYTICS_PERIOD),
});

/** A period's headline figures. */
export interface AnalyticsTotals {
  /** Unique visitors. */
  visitors: number;
  pageviews: number;
  /** Percent of visits that saw one page, 0 to 100. */
  bounceRate: number;
  /** A visit's average length, in seconds. */
  visitDuration: number;
}

/** One bucket of the period: a day, or a month for 12 months. */
export interface AnalyticsBucket extends AnalyticsTotals {
  /** Its first day, YYYY-MM-DD, in the site's time zone in Plausible. */
  date: string;
}

/** A row of a breakdown: a page, a source, a country or a device. */
export interface AnalyticsRow {
  name: string;
  visitors: number;
}

export interface AnalyticsReport {
  period: AnalyticsPeriod;
  /** The first and last day it covers, YYYY-MM-DD. */
  from: string;
  to: string;
  totals: AnalyticsTotals;
  /** The same figures for the period before, or null if they couldn't load. */
  previous: AnalyticsTotals | null;
  buckets: AnalyticsBucket[];
  pages: AnalyticsRow[];
  sources: AnalyticsRow[];
  countries: AnalyticsRow[];
  devices: AnalyticsRow[];
}

/**
 * What the Analytics page shows: the report, or why there's none. `url` is the
 * site's dashboard in Plausible.
 */
export type AnalyticsResult =
  | { status: "ok"; report: AnalyticsReport; url: string }
  /** This site has no analytics (lib/sites.ts). */
  | { status: "off" }
  /** The server isn't set up to read Plausible: these env vars are unset. */
  | { status: "unconfigured"; missing: string[]; url: string }
  | {
      status: "error";
      /** Plausible refused the key, didn't answer, or failed the query. */
      reason: "unauthorized" | "unreachable" | "failed";
      message: string;
      url: string;
    };

/** The site's dashboard in Plausible, showing `period`. */
export const plausibleDashboardUrl = (
  analytics: { origin: string; domain: string },
  period: AnalyticsPeriod,
) =>
  `${analytics.origin}/${encodeURIComponent(analytics.domain)}?period=${period}`;

// <-- Formatting -->

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/** A count: 1,284 up to 9,999, then 12.9K, 4.2M. */
export const formatCount = (value: number) =>
  Math.abs(value) < 10_000 ? whole.format(value) : compact.format(value);

/** A count with its noun: "1 visitor", "1,284 visitors". */
export const countOf = (value: number, noun: string) =>
  `${formatCount(value)} ${noun}${value === 1 ? "" : "s"}`;

/** A length of time from seconds: "45s", "1m 32s", "1h 5m". */
export function formatDuration(seconds: number) {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0)
    return total % 60 ? `${minutes}m ${total % 60}s` : `${minutes}m`;
  return `${total}s`;
}

export const formatPercent = (value: number) => `${whole.format(value)}%`;

/** A YYYY-MM-DD day (a calendar day, so read as UTC). */
const day = (date: string) => new Date(`${date}T00:00:00Z`);

const format_day = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const format_weekday = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const format_full_day = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const format_month = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const format_month_name = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** A bucket's names: in full (tooltips, the table) and short (the axis). */
export function bucketLabels(date: string, period: AnalyticsPeriod) {
  const value = day(date);
  return ANALYTICS_PERIODS[period].bucket === "month"
    ? {
        label: format_month_name.format(value),
        tick: format_month.format(value),
      }
    : { label: format_weekday.format(value), tick: format_day.format(value) };
}

/** The days a report covers: "Nov 20 – Dec 19, 2026". */
export function formatRange(from: string, to: string) {
  const start = day(from);
  const end = day(to);
  return start.getUTCFullYear() === end.getUTCFullYear()
    ? `${format_day.format(start)} – ${format_full_day.format(end)}`
    : `${format_full_day.format(start)} – ${format_full_day.format(end)}`;
}

/**
 * How a figure moved from the period before: a percent change, or for the
 * bounce rate (already a percent) the change in points. Null when there's
 * nothing to compare with (the period before didn't load).
 */
export function change(
  current: number,
  previous: number | undefined,
  unit: "percent" | "points",
): { value: number; label: string } | null {
  if (previous === undefined) return null;
  if (unit === "points") {
    const points = Math.round(current - previous);
    return {
      value: points,
      label: `${signed(points)} ${Math.abs(points) === 1 ? "pt" : "pts"}`,
    };
  }
  if (previous === 0) {
    return current > 0
      ? { value: 1, label: "up from 0" }
      : { value: 0, label: "0%" };
  }
  const percent = Math.round(((current - previous) / previous) * 100);
  return { value: percent, label: `${signed(percent)}%` };
}

const signed = (value: number) =>
  value > 0
    ? `+${whole.format(value)}`
    : value < 0
      ? `−${whole.format(-value)}`
      : "0";
