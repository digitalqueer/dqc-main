import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useState,
} from "react";
import { cn } from "./utils";

// Charts drawn with the Datatype font (see datatype.css). It turns text into
// marks: `{b:40}` is a bar 40% of full height, `{l:10,40,25}` a line through
// those points. Values must be whole numbers from 0 to 100; anything else is
// printed as text. The font size sets a chart's height and the width axis
// (font-stretch, 50% to 150%) how wide each bar or step is, so a chart is
// sized by picking a stretch for its shape, then a font size that fits its
// container (.datatype-fit).
//
// The sizes below were measured from Datatype 1.3.0 with line-height 1, in em.

/** Marks stand on a baseline this far above the bottom of their line box. */
const BASELINE_EM = 0.11;
/** A bar at 100 is this tall. */
const FULL_BAR_EM = 0.84;
/** A bar's middle, as a fraction of its width (the gap after it included). */
const BAR_MIDDLE = 0.35;

/** The width axis, as font-stretch percentages. Below 62.5%, bars touch. */
const STRETCH_MIN = 50;
const BAR_STRETCH_MIN = 62.5;
const STRETCH_MAX = 150;

/** One bar's width, with the gap after it. */
const barWidth = (stretch: number) => 0.0077 * stretch - 0.275;
/** A line's step from one point to the next. */
const lineStep = (stretch: number) => 0.007 * stretch - 0.25;
/** What a line's box has after its last point. */
const lineTail = (stretch: number) => 0.028 + 0.00056 * (stretch - 50);
/** How far a line's first point is from the start of its box. */
const LINE_START = 0.01625;
/** The most points one `{l:…}` takes; a longer line is drawn in pieces. */
const LINE_MAX_POINTS = 20;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
const round = (value: number) => Math.round(value * 1000) / 1000;
/**
 * A font-stretch the browser draws as given: browsers keep it in quarter
 * percents (55.1% is drawn at 55%), and a layout worked out for 55.1% puts
 * a line's later pieces a little off its earlier ones.
 */
const drawableStretch = (stretch: number) => Math.round(stretch * 4) / 4;

/**
 * `value` as a Datatype level, out of `max`: a whole number from 0 to 100.
 * Anything above zero is at least 1, so a small value still shows.
 */
export function datatypeLevel(value: number, max: number): number {
  if (!(max > 0) || !(value > 0)) return 0;
  return clamp(Math.round((value / max) * 100), 1, 100);
}

/**
 * The top of a chart's scale for values up to `max`: the next round number
 * (1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6 or 8, times a power of ten), at least 1.
 */
export function niceCeiling(max: number): number {
  if (!(max > 1)) return 1;
  const power = 10 ** Math.floor(Math.log10(max));
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(
    (candidate) => candidate * power >= max - 1e-9,
  );
  return Math.round((step ?? 10) * power);
}

interface Layout {
  /** The font-stretch, in percent. */
  stretch: number;
  /** The chart's width at that stretch, in em (its height is 1em). */
  width: number;
}

/** A stretch for `count` bars about `aspect` times as wide as they're tall. */
function barsLayout(count: number, aspect: number): Layout {
  const stretch = drawableStretch(
    clamp((aspect / count + 0.275) / 0.0077, BAR_STRETCH_MIN, STRETCH_MAX),
  );
  return { stretch, width: round(count * barWidth(stretch)) };
}

/** A stretch for a line through `points` points, about `aspect` times as wide as it's tall. */
function lineLayout(points: number, aspect: number): Layout {
  const steps = Math.max(1, points - 1);
  const stretch = drawableStretch(
    clamp(
      ((aspect - lineTail(100)) / steps + 0.25) / 0.007,
      STRETCH_MIN,
      STRETCH_MAX,
    ),
  );
  return {
    stretch,
    width: round(steps * lineStep(stretch) + lineTail(stretch)),
  };
}

/** The .datatype-fit variables (see datatype.css). */
function fitStyle(max_size: string, wide: Layout, narrow?: Layout) {
  return {
    "--datatype-max-size": max_size,
    "--datatype-wide-width": String(wide.width),
    "--datatype-wide-stretch": `${wide.stretch}%`,
    ...(narrow && {
      "--datatype-narrow-width": String(narrow.width),
      "--datatype-narrow-stretch": `${narrow.stretch}%`,
    }),
  } as CSSProperties;
}

interface DatatypeSparklineProps {
  /**
   * The points, oldest first and evenly spaced. A null has no value (say, a
   * day's bounce rate when nobody visited): the line runs straight across it
   * from the value before to the value after, and starts later or ends
   * sooner for nulls at the ends. Fewer than two points draws nothing.
   */
  values: readonly (number | null)[];
  /** The value at the top of the line's box (default: the largest). */
  max?: number;
  /** What the line shows, for screen readers. */
  label: string;
  /** About how many times wider than tall (default 4). */
  aspect?: number;
  /** The tallest it gets (default 3rem); it's narrower than its container then. */
  max_height?: string;
  className?: string;
}

/**
 * The line's levels out of `top`, from its first value to its last (`first`
 * is that value's index). A null between two values takes its place on the
 * straight line between them.
 */
function lineLevels(values: readonly (number | null)[], top: number) {
  const known = values.flatMap((value, index) =>
    value === null ? [] : [{ index, level: datatypeLevel(value, top) }],
  );
  if (known.length === 0) return null;
  const levels: number[] = [known[0].level];
  for (let k = 1; k < known.length; k++) {
    const from = known[k - 1];
    const to = known[k];
    for (let index = from.index + 1; index <= to.index; index++) {
      const along = (index - from.index) / (to.index - from.index);
      levels.push(Math.round(from.level + (to.level - from.level) * along));
    }
  }
  return { first: known[0].index, levels };
}

/**
 * A line too long for one `{l:…}`, in pieces of at most LINE_MAX_POINTS
 * points, each with its first point's index. Each piece starts a step before
 * the last one ends, so the two draw the step between their shared points
 * alike.
 */
function linePieces(levels: readonly number[]) {
  const pieces: { start: number; levels: number[] }[] = [];
  for (let start = 0; ; start += LINE_MAX_POINTS - 2) {
    pieces.push({
      start,
      levels: levels.slice(start, start + LINE_MAX_POINTS),
    });
    if (start + LINE_MAX_POINTS >= levels.length) return pieces;
  }
}

/**
 * A line across its container, for a trend beside a figure. It has no axes:
 * the figure beside it carries the numbers.
 */
export function DatatypeSparkline({
  values,
  max,
  label,
  aspect = 4,
  max_height = "3rem",
  className,
}: DatatypeSparklineProps) {
  if (values.length < 2) return null;
  const top = max ?? Math.max(0, ...values.filter((value) => value !== null));
  const line = lineLevels(values, top);
  const layout = lineLayout(values.length, aspect);
  const step = lineStep(layout.stretch);
  const pieces = line ? linePieces(line.levels) : [];
  // Where a point sits across the chart, in em, by its index in `values`.
  const x = (index: number) => LINE_START + index * step;

  return (
    <div className={cn("@container", className)}>
      <span
        role="img"
        aria-label={label}
        className="datatype datatype-fit relative block h-[1em]"
        style={{
          ...fitStyle(max_height, layout),
          width: `${layout.width}em`,
        }}
      >
        {line &&
          pieces.map((piece, index) => {
            // A piece's ends are drawn as ends, not as corners, so where two
            // pieces meet each is cut off halfway along the step they both
            // draw, and neither end shows.
            const start = line.first + piece.start;
            const end = start + piece.levels.length - 1;
            const from = index > 0 ? x(start + 0.5) : x(start) - 0.1;
            const to = index < pieces.length - 1 ? x(end - 0.5) : x(end) + 0.1;
            return (
              <span
                key={start}
                className="absolute top-0 h-full overflow-hidden"
                style={{
                  left: `${round(from)}em`,
                  width: `${round(to - from)}em`,
                }}
              >
                <span
                  className="absolute top-0"
                  style={{ left: `${round(x(start) - LINE_START - from)}em` }}
                >
                  {`{l:${piece.levels.join(",")}}`}
                </span>
              </span>
            );
          })}
      </span>
    </div>
  );
}

export interface DatatypeBarDatum {
  /** Unique among the bars, e.g. a date. */
  key: string;
  /** The bar's name in its tooltip and the table, e.g. "Thu, Dec 18". */
  label: string;
  /** Shorter, under the chart's first and last bars (default: `label`). */
  tick?: string;
  value: number;
}

interface DatatypeBarChartProps {
  /** The bars, in order (oldest first, for a time series). */
  data: readonly DatatypeBarDatum[];
  /** What the chart shows, for screen readers and the table, e.g. "Visitors per day". */
  title: string;
  /** The table's column headings, e.g. ["Day", "Visitors"]. */
  columns: readonly [string, string];
  /** A value as a number, for the axis and the table (default: as is). */
  format?: (value: number) => string;
  /** A value in words, for the tooltip, e.g. "1,284 visitors" (default: `format`). */
  describe?: (value: number) => string;
  /** About how many times wider than tall (default 6), bars allowing. */
  aspect?: number;
  /** The same in a container narrower than 30rem (default 3.5). */
  narrow_aspect?: number;
  /** The tallest it gets (default 10rem); it's narrower than its container then. */
  max_height?: string;
  className?: string;
}

/**
 * Columns across their container, one per datum, on a scale from zero to a
 * round number. Hovering a bar, or focusing the chart and using the arrow
 * keys, shows its value; "Show the numbers" opens them as a table.
 */
export function DatatypeBarChart({
  data,
  title,
  columns,
  format = String,
  describe = format,
  aspect = 6,
  narrow_aspect = 3.5,
  max_height = "10rem",
  className,
}: DatatypeBarChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const count = data.length;
  if (count === 0) return null;

  const top = niceCeiling(Math.max(...data.map(({ value }) => value)));
  const levels = data.map(({ value }) => datatypeLevel(value, top));
  const style = fitStyle(
    max_height,
    barsLayout(count, aspect),
    barsLayout(count, narrow_aspect),
  );
  const last = count - 1;
  const shown = active === null ? null : data[active];

  const onKeyDown = (event: KeyboardEvent) => {
    const from = active ?? last;
    const next = {
      ArrowLeft: Math.max(0, from - 1),
      ArrowRight: Math.min(last, from + 1),
      Home: 0,
      End: last,
    }[event.key];
    if (event.key === "Escape") setActive(null);
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
  };

  let tooltip: ReactNode = null;
  if (active !== null && shown) {
    // Over the bar's middle; slid left the further right it is, so it stays
    // within the chart.
    const at = (active + BAR_MIDDLE) / count;
    tooltip = (
      <div
        aria-hidden
        className="pointer-events-none absolute"
        style={{
          left: `${at * 100}%`,
          bottom: `${(levels[active] * FULL_BAR_EM) / 100}em`,
        }}
      >
        <div
          className="absolute bottom-0 mb-2 w-max border border-neutral-600 bg-neutral-950 px-2 py-1 text-xs shadow-lg"
          style={{ transform: `translateX(${-at * 100}%)` }}
        >
          <p className="text-neutral-300">{shown.label}</p>
          <p className="font-semibold">{describe(shown.value)}</p>
        </div>
      </div>
    );
  }

  return (
    <figure className={cn("flex flex-col gap-3", className)}>
      <div className="@container">
        {/* Focusable, so the keyboard can read the bars as the pointer
            does: the arrow keys move between them. A fieldset would be the
            semantic group, but this holds no form fields. */}
        {/* biome-ignore lint/a11y/useSemanticElements: see above */}
        <div
          role="group"
          aria-label={`${title}. Use the arrow keys to read each bar.`}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: see above
          tabIndex={0}
          onKeyDown={onKeyDown}
          onFocus={() => setActive((current) => current ?? last)}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
          className="datatype-fit w-max max-w-full pt-6 outline-offset-4 focus-visible:outline-1 focus-visible:outline-white"
          style={style}
        >
          <div className="relative">
            {/* The top of the scale. Bars never reach past it. */}
            <div
              aria-hidden
              className="absolute inset-x-0 border-t border-dashed border-neutral-700"
              style={{ bottom: `${FULL_BAR_EM}em` }}
            >
              <span className="absolute bottom-full left-0 mb-1 text-xs leading-none text-neutral-400">
                {format(top)}
              </span>
            </div>
            <div
              aria-hidden
              className="datatype text-chart flex items-end border-b border-neutral-500"
            >
              {levels.map((level, index) => (
                <span
                  key={data[index].key}
                  onPointerEnter={() => setActive(index)}
                  className={cn(
                    "inline-block",
                    index === active && "text-chart-highlight",
                  )}
                  style={{ marginBottom: `${-BASELINE_EM}em` }}
                >
                  {`{b:${level}}`}
                </span>
              ))}
            </div>
            {tooltip}
          </div>
          <div
            aria-hidden
            className="mt-1 flex justify-between gap-4 text-xs text-neutral-400"
          >
            <span>{data[0].tick ?? data[0].label}</span>
            {count > 1 && <span>{data[last].tick ?? data[last].label}</span>}
          </div>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {shown ? `${shown.label}: ${describe(shown.value)}` : ""}
      </p>
      <details className="text-sm">
        <summary className="w-max cursor-pointer text-neutral-300 hover:text-neutral-100">
          Show the numbers
        </summary>
        <table className="mt-2 w-full max-w-sm">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-neutral-700 text-neutral-300">
              <th scope="col" className="py-1 pr-4 text-left font-normal">
                {columns[0]}
              </th>
              <th scope="col" className="py-1 text-right font-normal">
                {columns[1]}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((datum) => (
              <tr key={datum.key} className="border-b border-neutral-800">
                <td className="py-1 pr-4">{datum.label}</td>
                <td className="py-1 text-right tabular-nums">
                  {format(datum.value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
