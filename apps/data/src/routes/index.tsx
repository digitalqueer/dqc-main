import type { Dataset } from "@dqc/data-contract";
import { UpdatedDate } from "@dqc/ui/DatasetTable";
import Main from "@dqc/ui/Main";
import { createFileRoute, Link as TanstackLink } from "@tanstack/react-router";
import { pageTitle } from "@/lib/app";
import { listPublicDatasets } from "@/server/functions/datasets.functions";

// The home page, for anyone: the public datasets, each linking to its own
// page, and TFP's newsletter archive. Admins' pages are under /dashboard.
export const Route = createFileRoute("/")({
  loader: () => listPublicDatasets(),
  head: () => ({
    meta: [
      { title: pageTitle("Datasets") },
      {
        name: "description",
        content:
          "Datasets the Digital Queer Collective keeps, such as the Trans Formations Project's archive of anti-trans legislation.",
      },
    ],
  }),
  component: RouteComponent,
});

const LINK_CLASSES =
  "underline decoration-neutral-500 underline-offset-4 hover:text-white hover:decoration-white focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white";

const NUMBER = new Intl.NumberFormat("en-US");

function RouteComponent() {
  const datasets = Route.useLoaderData();

  return (
    <Main>
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold">Datasets</h2>
        <p className="text-neutral-300">
          Data the Digital Queer Collective keeps, starting with the archive of
          the Trans Formations Project, which tracked anti-trans legislation
          across the United States until it closed in 2025. Anyone can browse it
          here; sign in to download a dataset as a CSV file.
        </p>
      </section>

      {datasets.length === 0 ? (
        <p className="text-neutral-300 italic">No datasets yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {datasets.map((dataset) => (
            <DatasetItem key={dataset.id} dataset={dataset} />
          ))}
        </ul>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-semibold">Archives</h2>
        <div className="flex flex-col gap-1 border border-neutral-700 p-4">
          <h3 className="text-lg font-semibold">
            <TanstackLink to="/tfp/newsletters" className={LINK_CLASSES}>
              TFP newsletters
            </TanstackLink>
          </h3>
          <p className="text-neutral-300">
            The Trans Formations Project's newsletters, as they were sent.
          </p>
        </div>
      </section>
    </Main>
  );
}

function DatasetItem({ dataset }: { dataset: Dataset }) {
  return (
    <li className="flex flex-col gap-1 border border-neutral-700 p-4">
      <h3 className="text-lg font-semibold">
        <TanstackLink
          to="/datasets/$datasetId"
          params={{ datasetId: dataset.id }}
          className={LINK_CLASSES}
        >
          {dataset.name}
        </TanstackLink>
      </h3>
      <p className="text-neutral-300">{dataset.description}</p>
      <p className="text-sm text-neutral-400">
        {dataset.source && <>From {dataset.source} · </>}
        {NUMBER.format(dataset.rowCount)}{" "}
        {dataset.rowCount === 1 ? "row" : "rows"}
        {dataset.updatedAt && (
          <>
            {" "}
            · Updated <UpdatedDate value={dataset.updatedAt} />
          </>
        )}
      </p>
    </li>
  );
}
