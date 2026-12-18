import Main from "@dqc/ui/Main";
import { createFileRoute } from "@tanstack/react-router";
import { pageTitle } from "@/lib/app";
import { formatSentOn, newsletterPath } from "@/lib/newsletters";
import { listPublicNewsletters } from "@/server/functions/newsletters.functions";

// The newsletter archive's list, for anyone: every copy, by year. Each links
// to the copy itself, which the server serves as it is (tfp/newsletters/$slug.ts).
export const Route = createFileRoute("/tfp/newsletters/")({
  loader: () => listPublicNewsletters(),
  head: () => ({
    meta: [
      { title: pageTitle("TFP newsletters") },
      {
        name: "description",
        content:
          "The Trans Formations Project's newsletters, as they were sent, archived by the Digital Queer Collective.",
      },
    ],
  }),
  component: RouteComponent,
});

type Newsletter = Awaited<ReturnType<typeof listPublicNewsletters>>[number];

const LINK_CLASSES =
  "underline decoration-neutral-500 underline-offset-4 hover:text-white hover:decoration-white focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white";

/** The newsletters by the year they were sent, newest first (as they come). */
function byYear(newsletters: Newsletter[]) {
  const years = new Map<string, Newsletter[]>();
  for (const newsletter of newsletters) {
    const year = newsletter.sentOn.slice(0, 4);
    years.set(year, [...(years.get(year) ?? []), newsletter]);
  }
  return [...years];
}

function RouteComponent() {
  const newsletters = Route.useLoaderData();
  const first = newsletters.at(-1);
  const last = newsletters[0];

  return (
    <Main>
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold">TFP newsletters</h2>
        <p className="text-neutral-300">
          The Trans Formations Project's newsletters
          {first && last
            ? `, ${formatSentOn(first.sentOn)} to ${formatSentOn(last.sentOn)},`
            : ""}{" "}
          as they were sent. TFP tracked anti-trans legislation across the
          United States until it closed in 2025; the Digital Queer Collective
          keeps this archive.
        </p>
      </section>

      {newsletters.length === 0 ? (
        <p className="text-neutral-300 italic">
          No newsletters have been archived yet.
        </p>
      ) : (
        byYear(newsletters).map(([year, items]) => (
          <section key={year} className="flex flex-col gap-3">
            <h3 className="text-xl font-semibold">{year}</h3>
            <ol className="flex flex-col gap-4">
              {items.map((newsletter) => (
                <li key={newsletter.slug} className="flex flex-col gap-1">
                  <p className="flex flex-col">
                    <span className="text-sm text-neutral-300">
                      {formatSentOn(newsletter.sentOn)}
                    </span>
                    <a
                      href={newsletterPath(newsletter.slug)}
                      className={`font-medium ${LINK_CLASSES}`}
                    >
                      {newsletter.title}
                    </a>
                  </p>
                  {newsletter.headlines && newsletter.headlines.length > 0 && (
                    <ul className="list-disc pl-5 text-sm text-neutral-300">
                      {newsletter.headlines.map((headline) => (
                        <li key={headline}>{headline}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          </section>
        ))
      )}
    </Main>
  );
}
