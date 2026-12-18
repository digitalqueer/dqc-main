import { LocalTime } from "@dqc/ui/LocalTime";

/** A run, as getDashboard and getImportFile return it. */
export interface ImportRunView {
  id: number;
  title: string;
  status: "running" | "succeeded" | "failed";
  fileName: string | null;
  startedBy: string | null;
  startedAt: Date;
  counts:
    | {
        records: string;
        added: number;
        changed: number;
        removed: number;
        unchanged: number;
      }[]
    | null;
  error: string | null;
}

const NUMBER = new Intl.NumberFormat("en-US");
const n = (value: number) => NUMBER.format(value);

const STATUS_LABELS: Record<ImportRunView["status"], string> = {
  running: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
};

const STATUS_CLASSES: Record<ImportRunView["status"], string> = {
  running: "text-sky-300",
  succeeded: "text-emerald-300",
  failed: "text-rose-300",
};

/** E.g. "bills: 3 added, 1 changed, 1,799 unchanged". */
export function formatCounts(counts: NonNullable<ImportRunView["counts"]>) {
  return counts
    .map(
      (count) =>
        `${count.records}: ${n(count.added)} added, ${n(count.changed)} changed${count.removed > 0 ? `, ${n(count.removed)} removed` : ""}, ${n(count.unchanged)} unchanged`,
    )
    .join("; ");
}

/** A run: what it imported, how it went, and what it changed or why it failed. */
export function ImportRunItem({ run }: { run: ImportRunView }) {
  return (
    <li className="flex flex-col gap-1 border border-neutral-700 p-3">
      <p>
        <span className="font-semibold">{run.title}</span>, run {run.id}:{" "}
        <span className={STATUS_CLASSES[run.status]}>
          {STATUS_LABELS[run.status]}
        </span>
        , <LocalTime date={run.startedAt} />
      </p>
      {(run.fileName || run.startedBy) && (
        <p className="text-sm text-neutral-300">
          {run.fileName && <>From {run.fileName}</>}
          {run.fileName && run.startedBy && ", "}
          {run.startedBy && (run.fileName ? "by " : "By ")}
          {run.startedBy}
        </p>
      )}
      {run.counts && (
        <p className="text-sm text-neutral-300">{formatCounts(run.counts)}</p>
      )}
      {run.error && (
        <pre className="overflow-x-auto text-sm whitespace-pre-wrap text-red-300">
          {run.error}
        </pre>
      )}
    </li>
  );
}
