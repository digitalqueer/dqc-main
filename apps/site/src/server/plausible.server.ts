// Server-only: the site's numbers from Plausible's Stats API (v2), for the
// dashboard's Analytics page. Requests carry PLAUSIBLE_API_KEY, which never
// leaves the server. A report takes seven queries; it's kept for five minutes,
// so the page costs Plausible at most about 84 requests an hour per period
// however often it's opened, and a failure for 30 seconds, so an outage
// doesn't make every visit wait for the timeout.
//
// The query's date ranges ("30d", "12mo") need Plausible CE 3.0 or later.
import * as z from "zod";
import {
  ANALYTICS_PERIODS,
  type AnalyticsPeriod,
  type AnalyticsReport,
  type AnalyticsResult,
  type AnalyticsRow,
  type AnalyticsTotals,
  plausibleDashboardUrl,
} from "../lib/analytics";
import { getSite } from "../lib/site";
import { getServerEnv } from "./env.server";

const FRESH_MS = 5 * 60_000;
const FAILED_MS = 30_000;
const TIMEOUT_MS = 8_000;
/** Rows in each breakdown (pages, sources, countries, devices). */
const BREAKDOWN_ROWS = 8;

type FailureReason = Extract<AnalyticsResult, { status: "error" }>["reason"];

class PlausibleError extends Error {
  constructor(
    message: string,
    readonly reason: FailureReason,
  ) {
    super(message);
    this.name = "PlausibleError";
  }
}

interface PlausibleConfig {
  /** Where the API is, without a trailing slash. */
  url: string;
  key: string;
  /** The site's ID in Plausible: its domain. */
  domain: string;
}

const responseSchema = z.object({
  results: z.array(
    z.object({
      metrics: z.array(z.number().nullable()),
      dimensions: z.array(z.coerce.string()),
    }),
  ),
  meta: z.object({ time_labels: z.array(z.string()).optional() }).optional(),
  // The query as Plausible ran it, with "30d" as the dates it covered.
  query: z.object({ date_range: z.tuple([z.string(), z.string()]) }),
});

type QueryResponse = z.infer<typeof responseSchema>;

/** The figures the headline and the chart show, in this order. */
const METRICS = ["visitors", "pageviews", "bounce_rate", "visit_duration"];

/** A query (see Plausible's Stats API docs); the site's ID is added. */
async function query(
  config: PlausibleConfig,
  body: Record<string, unknown>,
): Promise<QueryResponse> {
  let response: Response;
  try {
    response = await fetch(`${config.url}/api/v2/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ site_id: config.domain, ...body }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const timed_out = error instanceof Error && error.name === "TimeoutError";
    throw new PlausibleError(
      timed_out
        ? `Plausible didn't answer within ${TIMEOUT_MS / 1000} seconds.`
        : `Plausible couldn't be reached at ${config.url}.`,
      "unreachable",
    );
  }

  const text = await response.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Not JSON (a proxy's error page, say): described by its status below.
  }
  if (!response.ok) {
    const said =
      json && typeof json === "object" && "error" in json
        ? String(json.error)
        : `It answered ${response.status} ${response.statusText}.`.trim();
    if (response.status === 401 || response.status === 403) {
      throw new PlausibleError(said, "unauthorized");
    }
    if (response.status >= 500) {
      throw new PlausibleError(
        `Plausible had a problem (${response.status}).`,
        "unreachable",
      );
    }
    throw new PlausibleError(said, "failed");
  }
  const parsed = responseSchema.safeParse(json);
  if (!parsed.success) {
    throw new PlausibleError(
      "Plausible's answer wasn't what this page expects. It needs Plausible CE 3.0 or later.",
      "failed",
    );
  }
  return parsed.data;
}

const totalsFrom = (metrics: readonly (number | null)[] = []) => ({
  visitors: metrics[0] ?? 0,
  pageviews: metrics[1] ?? 0,
  bounceRate: metrics[2] ?? 0,
  visitDuration: metrics[3] ?? 0,
});

/** A YYYY-MM-DD day moved by `days` days, or by whole years. */
function shift(date: string, { days = 0, years = 0 } = {}) {
  const [year, month, day] = date.split("-").map(Number);
  // Feb 29 a year back is Feb 28.
  const last_day = new Date(Date.UTC(year + years, month, 0)).getUTCDate();
  const moved = new Date(
    Date.UTC(year + years, month - 1, Math.min(day, last_day) + days),
  );
  return moved.toISOString().slice(0, 10);
}

/** The period just before `from`–`to`, as long as it. */
function previousRange(period: AnalyticsPeriod, from: string, to: string) {
  if (ANALYTICS_PERIODS[period].bucket === "month") {
    return [shift(from, { years: -1 }), shift(to, { years: -1 })];
  }
  const length =
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000 +
    1;
  return [shift(from, { days: -length }), shift(from, { days: -1 })];
}

async function loadReport(
  config: PlausibleConfig,
  period: AnalyticsPeriod,
): Promise<AnalyticsReport> {
  const bucket = `time:${ANALYTICS_PERIODS[period].bucket}`;
  const breakdown = (dimension: string) =>
    query(config, {
      metrics: ["visitors"],
      date_range: period,
      dimensions: [dimension],
      order_by: [["visitors", "desc"]],
      pagination: { limit: BREAKDOWN_ROWS },
    }).then(({ results }): AnalyticsRow[] =>
      results.map(({ metrics, dimensions }) => ({
        name: dimensions[0] ?? "",
        visitors: metrics[0] ?? 0,
      })),
    );

  const [totals, series, pages, sources, countries, devices] =
    await Promise.all([
      query(config, { metrics: METRICS, date_range: period }),
      query(config, {
        metrics: METRICS,
        date_range: period,
        dimensions: [bucket],
        include: { time_labels: true },
      }),
      breakdown("event:page"),
      breakdown("visit:source"),
      breakdown("visit:country_name"),
      breakdown("visit:device"),
    ]);

  // The dates Plausible used, in the site's time zone (e.g.
  // 2026-11-20T00:00:00-05:00).
  const [from, to] = totals.query.date_range.map((value) => value.slice(0, 10));
  const previous = await query(config, {
    metrics: METRICS,
    date_range: previousRange(period, from, to),
  }).then(
    ({ results }): AnalyticsTotals => totalsFrom(results[0]?.metrics),
    (error: unknown) => {
      // The page still has this period's figures, without the comparison.
      console.error("Plausible: the previous period failed:", error);
      return null;
    },
  );

  // A bucket with no visits has no row: time_labels lists them all.
  const by_date = new Map(
    series.results.map(({ metrics, dimensions }) => [
      (dimensions[0] ?? "").slice(0, 10),
      totalsFrom(metrics),
    ]),
  );
  const dates = (series.meta?.time_labels ?? [...by_date.keys()]).map((label) =>
    label.slice(0, 10),
  );

  return {
    period,
    from,
    to,
    totals: totalsFrom(totals.results[0]?.metrics),
    previous,
    buckets: dates.map((date) => ({
      date,
      ...(by_date.get(date) ?? totalsFrom()),
    })),
    pages,
    sources,
    countries,
    devices,
  };
}

const cache = new Map<
  string,
  { until: number; value: Promise<AnalyticsReport> }
>();

/** `load()`'s report, shared until it's five minutes old (30 seconds if it failed). */
function cached(key: string, load: () => Promise<AnalyticsReport>) {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.until > now) return hit.value;

  const entry = { until: now + FRESH_MS, value: load() };
  cache.set(key, entry);
  entry.value.catch((error: unknown) => {
    entry.until = Date.now() + FAILED_MS;
    console.error(`Plausible: ${key} failed:`, error);
  });
  return entry.value;
}

/** The site's figures for `period`, or why there are none. Never fails. */
export async function getAnalyticsReport(
  period: AnalyticsPeriod,
): Promise<AnalyticsResult> {
  const { analytics } = getSite();
  if (!analytics) return { status: "off" };
  const url = plausibleDashboardUrl(analytics, period);
  const { plausible } = getServerEnv();
  if (!plausible.apiKey) {
    return { status: "unconfigured", missing: ["PLAUSIBLE_API_KEY"], url };
  }

  const config: PlausibleConfig = {
    url: (plausible.apiUrl || analytics.origin).replace(/\/+$/, ""),
    key: plausible.apiKey,
    domain: analytics.domain,
  };
  try {
    const report = await cached(`${config.domain} ${period}`, () =>
      loadReport(config, period),
    );
    return { status: "ok", report, url };
  } catch (error) {
    return error instanceof PlausibleError
      ? { status: "error", reason: error.reason, message: error.message, url }
      : {
          status: "error",
          reason: "failed",
          message: "The figures couldn't be put together.",
          url,
        };
  }
}
