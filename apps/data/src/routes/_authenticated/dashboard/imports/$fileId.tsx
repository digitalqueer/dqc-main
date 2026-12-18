import Button from "@dqc/ui/Button";
import { LocalTime } from "@dqc/ui/LocalTime";
import Main from "@dqc/ui/Main";
import { Select } from "@dqc/ui/Select";
import { useToast } from "@dqc/ui/Toast";
import { createFileRoute, notFound, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useId, useState } from "react";
import { formatCounts, ImportRunItem } from "@/components/ImportRunItem";
import { pageTitle } from "@/lib/app";
import {
  type ColumnMapping,
  formatBytes,
  importFileIdSchema,
} from "@/lib/imports";
import {
  checkImport,
  getImportFile,
  runImport,
} from "@/server/functions/imports.functions";

export const Route = createFileRoute(
  "/_authenticated/dashboard/imports/$fileId",
)({
  staticData: { breadcrumb: Breadcrumb },
  loader: ({ params }) => {
    if (!importFileIdSchema.safeParse({ id: params.fileId }).success) {
      throw notFound();
    }
    return getImportFile({ data: { id: params.fileId } });
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: pageTitle(
          loaderData ? `Import ${loaderData.file.fileName}` : "Import",
        ),
      },
    ],
  }),
  component: RouteComponent,
});

function Breadcrumb(): string {
  return Route.useLoaderData().file.fileName;
}

type ImportResult = Awaited<ReturnType<typeof checkImport>>;

/** The latest check or import, and the destination and mapping it was for. */
interface Outcome {
  kind: "check" | "import";
  /** The destination and mapping, as JSON, so a change makes it stale. */
  request: string;
  result: ImportResult;
}

const NUMBER = new Intl.NumberFormat("en-US");
const plural = (count: number, one: string, many: string) =>
  `${NUMBER.format(count)} ${count === 1 ? one : many}`;

/** What a check or import found: its problems, or what it changed. */
function OutcomePanel({ outcome }: { outcome: Outcome }) {
  const { kind, result } = outcome;
  if (result.status === "problems") {
    const more = result.problem_count - result.problems.length;
    return (
      <div className="flex flex-col gap-2 border border-rose-300 p-3">
        <p className="font-medium">
          {kind === "check" ? "The check" : "The import"} found{" "}
          {plural(result.problem_count, "problem", "problems")}
          {kind === "import" && ", so nothing was imported"}:
        </p>
        <ul className="list-disc pl-5 text-sm">
          {result.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
        {more > 0 && (
          <p className="text-sm">…and {plural(more, "more", "more")}.</p>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 border border-emerald-300 p-3">
      <p className="font-medium">
        {kind === "check"
          ? "No problems. Importing it would change:"
          : `Imported (run ${result.run_id}):`}
      </p>
      <ul className="list-disc pl-5 text-sm">
        {result.counts.map((count) => (
          <li key={count.records}>{formatCounts([count])}</li>
        ))}
      </ul>
    </div>
  );
}

function RouteComponent() {
  const { file, destinations, default_destination, runs } =
    Route.useLoaderData();
  const router = useRouter();
  const toast = useToast();
  const check_import = useServerFn(checkImport);
  const run_import = useServerFn(runImport);
  const id = useId();

  const [destination_name, set_destination_name] =
    useState(default_destination);
  // Each destination's mapping, kept while another is picked.
  const [mappings, set_mappings] = useState<Record<string, ColumnMapping>>(() =>
    Object.fromEntries(
      destinations.map((destination) => [
        destination.name,
        destination.mapping,
      ]),
    ),
  );
  const [outcome, set_outcome] = useState<Outcome | null>(null);
  const [busy, set_busy] = useState<"check" | "import" | null>(null);

  const destination =
    destinations.find((item) => item.name === destination_name) ??
    destinations[0];
  const mapping = mappings[destination.name];
  const request = JSON.stringify([destination.name, mapping]);
  const current = outcome?.request === request ? outcome : null;
  const can_import =
    current?.kind === "check" && current.result.status === "ok";
  const used = new Set(Object.values(mapping));
  const unused = file.headers.filter((header) => !used.has(header));

  const set_column = (key: string, header: string) =>
    set_mappings((all) => ({
      ...all,
      [destination.name]: { ...all[destination.name], [key]: header || null },
    }));

  const start = async (kind: Outcome["kind"]) => {
    if (busy) return;
    set_busy(kind);
    // The last result goes while this one runs, so it's never mistaken for it.
    set_outcome(null);
    const data = { fileId: file.id, destination: destination.name, mapping };
    try {
      const result =
        kind === "check"
          ? await check_import({ data })
          : await run_import({ data });
      set_outcome({ kind, request, result });
      if (kind === "import") {
        if (result.status === "ok") {
          toast.success({
            title: `Imported ${file.fileName} into ${destination.title}`,
          });
        } else {
          toast.danger({ title: "The import found problems" });
        }
        await router.invalidate();
      }
    } catch (error) {
      toast.danger({
        title:
          kind === "check" ? "Couldn't check the file" : "Couldn't import it",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      set_busy(null);
    }
  };

  return (
    <Main>
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-semibold break-words">
            {file.fileName}
          </h2>
          <p className="text-sm text-neutral-300">
            {plural(file.rowCount, "row", "rows")},{" "}
            {plural(file.headers.length, "column", "columns")},{" "}
            {formatBytes(file.byteSize)} · Uploaded by{" "}
            {file.uploadedBy ?? "someone who's since left"}{" "}
            <LocalTime date={file.createdAt} />
          </p>
        </div>

        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void start("check");
          }}
        >
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-destination`} className="font-medium">
              Import into
            </label>
            <Select
              id={`${id}-destination`}
              aria-describedby={`${id}-destination-description`}
              value={destination.name}
              onChange={(event) => set_destination_name(event.target.value)}
              wrapper_className="w-full sm:w-80"
            >
              {destinations.map((item) => (
                <option key={item.name} value={item.name}>
                  {item.title}
                </option>
              ))}
            </Select>
            <p
              id={`${id}-destination-description`}
              className="text-sm text-neutral-300"
            >
              {destination.description}
            </p>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-medium">Columns</legend>
            <p className="text-sm text-neutral-300">
              Pick the column that fills each field. A field that's not imported
              is empty in every record. Your choices are kept for this
              destination's next import.
            </p>
            <ul className="flex flex-col divide-y divide-neutral-800 border border-neutral-700">
              {destination.fields.map((field) => {
                const header = mapping[field.key] ?? "";
                const samples = header ? (file.sample[header] ?? []) : [];
                const field_id = `${id}-${destination.name}-${field.key}`;
                return (
                  <li
                    key={field.key}
                    className="grid gap-2 p-2 sm:grid-cols-[1fr_18rem] sm:items-start"
                  >
                    <div className="flex flex-col gap-0.5">
                      <label htmlFor={field_id} className="font-medium">
                        {field.label}
                        {field.required && (
                          <span className="text-sm font-normal text-neutral-300">
                            {" "}
                            (required)
                          </span>
                        )}
                      </label>
                      {field.hint && (
                        <p
                          id={`${field_id}-hint`}
                          className="text-sm text-neutral-300"
                        >
                          {field.hint}
                        </p>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-col gap-1">
                      <Select
                        id={field_id}
                        aria-describedby={
                          field.hint ? `${field_id}-hint` : undefined
                        }
                        value={header}
                        onChange={(event) =>
                          set_column(field.key, event.target.value)
                        }
                      >
                        <option value="">Not imported</option>
                        {file.headers.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </Select>
                      {samples.length > 0 && (
                        <p
                          className="truncate text-xs text-neutral-400"
                          title={samples.join("\n")}
                        >
                          e.g. {samples.join(" · ")}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </fieldset>

          {unused.length > 0 && (
            <p className="text-sm text-neutral-300">
              Not imported from the file: {unused.join(", ")}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              loading={busy === "check"}
              disabled={busy !== null}
            >
              Check
            </Button>
            <Button
              type="button"
              variant="success"
              loading={busy === "import"}
              disabled={!can_import || busy !== null}
              onClick={() => void start("import")}
            >
              Import
            </Button>
            {!can_import && (
              <p className="text-sm text-neutral-300">
                Import is ready once a check finds no problems.
              </p>
            )}
          </div>
        </form>

        <div aria-live="polite">
          {current && <OutcomePanel outcome={current} />}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h3 className="text-xl font-semibold">Imports of this file</h3>
        {runs.length === 0 ? (
          <p className="text-neutral-300 italic">Not imported yet</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {runs.map((run) => (
              <ImportRunItem key={run.id} run={run} />
            ))}
          </ul>
        )}
      </section>
    </Main>
  );
}
