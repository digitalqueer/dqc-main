import { type AnalyticsRow, formatCount } from "@/lib/analytics";

interface BreakdownProps {
  title: string;
  /** What the rows are, over their names, e.g. "Page". */
  name: string;
  rows: readonly AnalyticsRow[];
  /** The period's visitors: each bar shows a row's share of them. */
  total: number;
}

/**
 * The top rows of a breakdown (pages, sources, ...), each with its visitors
 * and a bar for its share of all the period's visitors.
 */
export function Breakdown({ title, name, rows, total }: BreakdownProps) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h3 className="text-lg font-semibold">{title}</h3>
      {rows.length > 0 ? (
        <>
          <p
            aria-hidden
            className="flex justify-between text-xs text-neutral-400"
          >
            <span>{name}</span>
            <span>Visitors</span>
          </p>
          <ol className="flex flex-col gap-2.5">
            {rows.map((row) => {
              const share = total > 0 ? (row.visitors / total) * 100 : 0;
              return (
                <li key={row.name} className="flex flex-col gap-1 text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate" title={row.name}>
                      {row.name || "(none)"}
                    </span>
                    <span className="tabular-nums">
                      {formatCount(row.visitors)}
                    </span>
                  </div>
                  <div aria-hidden className="bg-chart/20 h-1">
                    <div
                      className="bg-chart h-full"
                      style={{ width: `${Math.min(100, share)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      ) : (
        <p className="text-sm text-neutral-300 italic">None in this period</p>
      )}
    </section>
  );
}
