import type { AnalyticsResult } from "@/lib/analytics";

/** Why there are no figures: the site has no analytics, or Plausible can't be read. */
export function AnalyticsProblem({
  result,
}: {
  result: Exclude<AnalyticsResult, { status: "ok" }>;
}) {
  if (result.status === "off") {
    return (
      <p className="text-neutral-300 italic">
        This site doesn't collect analytics.
      </p>
    );
  }

  const open = (
    <a
      href={result.url}
      target="_blank"
      rel="noreferrer"
      className="underline hover:text-neutral-100"
    >
      Open Plausible
    </a>
  );

  if (result.status === "unconfigured") {
    return (
      <p className="border border-yellow-200 bg-yellow-950/40 p-3 text-sm">
        The figures can't load: the server isn't set up to read Plausible. Set{" "}
        {result.missing.map((name, index) => (
          <span key={name}>
            {index > 0 && " and "}
            <code>{name}</code>
          </span>
        ))}{" "}
        in the server environment to a Stats API key (in Plausible: Settings,
        API Keys, New API Key, made in the team that has this site), then
        restart the server. {open} to see them there.
      </p>
    );
  }

  const what = {
    unauthorized:
      "Plausible refused the server's key. Check that PLAUSIBLE_API_KEY is a Stats API key from the team that has this site.",
    unreachable: "Plausible can't be reached right now. Try again in a minute.",
    failed: "Plausible couldn't answer.",
  }[result.reason];
  return (
    <div className="flex flex-col gap-1 border border-rose-300 bg-rose-950/40 p-3 text-sm">
      <p>
        The figures can't load. {what} {open} to see them there.
      </p>
      <p className="text-rose-200">{result.message}</p>
    </div>
  );
}
