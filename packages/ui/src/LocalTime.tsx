import { useSyncExternalStore } from "react";

const DATE_TIME_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

/** For the server, which can't know the viewer's time zone. */
const UTC_DATE_TIME_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

/** Formats a date and time for display, e.g. "Nov 19, 2026, 4:12 PM". */
export function formatLocalTime(date: Date) {
  return DATE_TIME_FORMAT.format(date);
}

const subscribe = () => () => {};

/**
 * A date and time in the viewer's locale and time zone. The server renders
 * it in UTC, and says so; once the page hydrates, React renders it again in
 * the viewer's time zone. One that mounts after that renders local at once.
 */
export function LocalTime({ date }: { date: Date }) {
  const is_hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return (
    <time dateTime={date.toISOString()}>
      {is_hydrated
        ? formatLocalTime(date)
        : `${UTC_DATE_TIME_FORMAT.format(date)} UTC`}
    </time>
  );
}
