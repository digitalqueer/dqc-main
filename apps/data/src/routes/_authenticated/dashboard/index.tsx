import { LocalTime } from "@dqc/ui/LocalTime";
import Main from "@dqc/ui/Main";
import { createFileRoute } from "@tanstack/react-router";
import { ArchiveIcon, DownloadIcon } from "lucide-react";
import type { ReactNode } from "react";
import { pageTitle } from "@/lib/app";
import { getDashboard } from "@/server/functions/dashboard.functions";

export const Route = createFileRoute("/_authenticated/dashboard/")({
  loader: () => getDashboard(),
  head: () => ({ meta: [{ title: pageTitle("Dashboard") }] }),
  component: RouteComponent,
});

const NUMBER = new Intl.NumberFormat("en-US");
const n = (value: number) => NUMBER.format(value);

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border border-neutral-700 p-3">
      <dt className="text-sm text-neutral-300">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function SectionHeading({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <h2 className="flex items-center gap-2 text-2xl font-semibold text-neutral-300">
      {icon}
      {children}
    </h2>
  );
}

function RouteComponent() {
  const { user } = Route.useRouteContext();
  const { tfp, imports } = Route.useLoaderData();

  return (
    <Main>
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-semibold">Dashboard</h2>
        <p className="text-sm text-neutral-300">Signed in as {user.name}</p>
      </div>

      <section className="flex flex-col gap-4">
        <SectionHeading
          icon={<ArchiveIcon strokeWidth={1.5} size={20} aria-hidden />}
        >
          Trans Formations Project archive
        </SectionHeading>
        {tfp.bills.count === 0 ? (
          <p className="text-neutral-300 italic">
            Nothing imported yet. Import TFP's export with{" "}
            <code>pnpm --filter @dqc/data import:tfp &lt;folder&gt;</code> (see
            the README).
          </p>
        ) : (
          <dl className="grid gap-2 sm:grid-cols-2">
            <Fact label="Bills">
              {n(tfp.bills.count)}, with activity from{" "}
              {tfp.bills.first_activity} to {tfp.bills.last_activity}
              <ul className="mt-1 text-sm text-neutral-300">
                {tfp.bills.by_status.map((row) => (
                  <li key={row.status}>
                    {row.status}: {n(row.count)}
                  </li>
                ))}
              </ul>
            </Fact>
            <Fact label="Legislators">
              {n(tfp.legislators)}
              <ul className="mt-1 text-sm text-neutral-300">
                <li>Sponsorships: {n(tfp.sponsors)}</li>
                <li>Listed to contact: {n(tfp.contacts)}</li>
              </ul>
            </Fact>
            <Fact label="Votes">
              {n(tfp.yea_votes + tfp.nay_votes)}
              <ul className="mt-1 text-sm text-neutral-300">
                <li>Yea: {n(tfp.yea_votes)}</li>
                <li>Nay: {n(tfp.nay_votes)}</li>
              </ul>
            </Fact>
            <Fact label="Newsletters">
              {n(tfp.newsletters.count)}, from {tfp.newsletters.first} to{" "}
              {tfp.newsletters.last}
            </Fact>
          </dl>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <SectionHeading
          icon={<DownloadIcon strokeWidth={1.5} size={20} aria-hidden />}
        >
          Imports
        </SectionHeading>
        {imports.length === 0 ? (
          <p className="text-neutral-300 italic">No imports yet</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {imports.map((run) => (
              <li
                key={run.id}
                className="flex flex-col gap-1 border border-neutral-700 p-3"
              >
                <p>
                  <span className="font-semibold">{run.source}</span>, run{" "}
                  {run.id}: {run.status}, <LocalTime date={run.startedAt} />
                </p>
                {run.counts && (
                  <p className="text-sm text-neutral-300">
                    {run.counts
                      .map(
                        (counts) =>
                          `${counts.records}: ${n(counts.added)} added, ${n(counts.changed)} changed${counts.removed > 0 ? `, ${n(counts.removed)} removed` : ""}, ${n(counts.unchanged)} unchanged`,
                      )
                      .join("; ")}
                  </p>
                )}
                {run.error && (
                  <pre className="overflow-x-auto text-sm whitespace-pre-wrap text-red-300">
                    {run.error}
                  </pre>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </Main>
  );
}
