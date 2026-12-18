// Imports a CSV file from the resources bucket into a destination, with the
// column mapping picked on the Imports page: reads the file, fills each
// field from its column, checks every row, then writes them in one
// transaction. A check does the same, then rolls back, to count what an
// import would change. Problems with the file or its rows stop either before
// anything is written, and come back as a list.
import type { ColumnMapping } from "../../lib/imports";
import type { ImportFile } from "../database/schema.server";
import { ImportBusyError } from "../database/upsert.server";
import type { ImportMappingsRepository } from "../repositories/import-mappings.repository.server";
import type {
  ImportRunCounts,
  ImportRunsRepository,
} from "../repositories/import-runs.repository.server";
import { type ResourceStorage, storageError } from "../storage.server";
import { CsvFileError, type CsvTable, isBlankRow, readCsv } from "./csv.server";
import type {
  FileRow,
  ImportDestination,
  ImportTargets,
} from "./destinations.server";
import { TFP_ARCHIVE_DESTINATIONS } from "./tfp-destinations.server";

/** Every destination, in the order the Imports page lists them. */
export const DESTINATIONS: ImportDestination[] = [...TFP_ARCHIVE_DESTINATIONS];

export function findDestination(name: string) {
  return DESTINATIONS.find((destination) => destination.name === name) ?? null;
}

/**
 * What a run imported into, by its title. "tfp-archive" is the import of
 * TFP's JSON files that came before the destinations.
 */
export function importSourceTitle(source: string) {
  if (source === "tfp-archive") return "TFP archive (JSON)";
  return findDestination(source)?.title ?? source;
}

/** An import run, as the dashboard and the Imports pages show it. */
export function toImportRunView(
  run: Awaited<ReturnType<ImportRunsRepository["listRecent"]>>[number],
) {
  return {
    id: run.id,
    title: importSourceTitle(run.source),
    status: run.status,
    fileName: run.fileName,
    startedBy: run.startedByName,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    counts: run.counts,
    error: run.error,
  };
}

/** For matching headers to fields: no case, spaces or punctuation. */
const normalize = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Where a mapping for a file starts: each field's column from the saved
 * mapping, when the file has that column (or none, when that's what was
 * saved), or else the column named like the field. `matched` counts the
 * fields with a column, to guess which destination a file is for.
 */
export function suggestMapping(
  destination: ImportDestination,
  headers: string[],
  saved: ColumnMapping | undefined,
) {
  const headers_by_name = new Map(
    headers.map((header) => [normalize(header), header]),
  );
  let matched = 0;
  const mapping: ColumnMapping = {};
  for (const field of destination.fields) {
    const saved_header = saved?.[field.key];
    let header: string | null;
    if (saved_header && headers.includes(saved_header)) {
      header = saved_header;
    } else if (saved && field.key in saved && saved_header === null) {
      header = null;
    } else {
      header =
        headers_by_name.get(normalize(field.label)) ??
        headers_by_name.get(normalize(field.key)) ??
        null;
    }
    if (header) matched++;
    mapping[field.key] = header;
  }
  return { mapping, matched };
}

/** The repositories an import uses. */
export interface ImportSources extends ImportTargets {
  importRuns: ImportRunsRepository;
  importMappings: ImportMappingsRepository;
}

export type ImportResult =
  | { status: "problems"; problems: string[]; problem_count: number }
  | { status: "ok"; counts: ImportRunCounts };

/** How many problems come back to the page (all of them are counted). */
const PROBLEMS_SHOWN = 100;
/** How many a failed run's error keeps. */
const PROBLEMS_LOGGED = 20;

/** The first problems as one message, for a failed run's error. */
function problemsMessage(problems: string[], total: number) {
  const shown = problems.slice(0, PROBLEMS_LOGGED);
  const more = total - shown.length;
  return [
    `The import found ${total} problem${total === 1 ? "" : "s"}:`,
    ...shown.map((problem) => `  ${problem}`),
    ...(more > 0 ? [`  ...and ${more} more`] : []),
  ].join("\n");
}

/** The file's rows as the destination's fields, or what's wrong with the mapping. */
function toFileRows(
  destination: ImportDestination,
  table: CsvTable,
  mapping: ColumnMapping,
): { problems: string[]; rows: FileRow[] } {
  const problems: string[] = [];
  const columns: [key: string, index: number | null][] = [];
  for (const field of destination.fields) {
    const header = mapping[field.key] ?? null;
    if (header === null) {
      if (field.required) {
        problems.push(
          `${field.label}: pick the column that holds it. Every row needs one.`,
        );
      }
      columns.push([field.key, null]);
      continue;
    }
    const index = table.headers.indexOf(header);
    if (index === -1) {
      problems.push(
        `${field.label}: the file has no column named “${header}”.`,
      );
      continue;
    }
    columns.push([field.key, index]);
  }
  if (problems.length > 0) return { problems, rows: [] };

  const rows = table.rows.flatMap((cells, index) =>
    isBlankRow(cells)
      ? []
      : [
          {
            // The header is row 1.
            number: index + 2,
            values: Object.fromEntries(
              columns.map(([key, column]) => [
                key,
                column === null ? null : cells[column].trim() || null,
              ]),
            ),
          },
        ],
  );
  if (rows.length === 0) {
    return { problems: ["The file has no rows to import."], rows };
  }
  return { problems, rows };
}

/** Reads, checks and (unless it's a dry run) writes; problems come back. */
async function attempt(
  sources: ImportSources,
  storage: ResourceStorage,
  file: ImportFile,
  destination: ImportDestination,
  mapping: ColumnMapping,
  dry_run: boolean,
): Promise<ImportResult> {
  const problems = (list: string[]): ImportResult => ({
    status: "problems",
    problems: list.slice(0, PROBLEMS_SHOWN),
    problem_count: list.length,
  });

  let bytes: Uint8Array | null;
  try {
    bytes = await storage.read(file.storageKey);
  } catch (error) {
    throw storageError(error);
  }
  if (!bytes) {
    return problems(["The file is no longer in storage. Upload it again."]);
  }

  let table: CsvTable;
  try {
    table = readCsv(bytes);
  } catch (error) {
    if (error instanceof CsvFileError) {
      return problems([`The file can't be read. ${error.message}`]);
    }
    throw error;
  }

  const file_rows = toFileRows(destination, table, mapping);
  if (file_rows.problems.length > 0) return problems(file_rows.problems);

  const prepared = await destination.prepare(file_rows.rows, sources);
  if (!("write" in prepared)) return problems(prepared.problems);

  try {
    return { status: "ok", counts: await prepared.write({ dryRun: dry_run }) };
  } catch (error) {
    if (error instanceof ImportBusyError) {
      return problems([`${error.message} Try again when it's finished.`]);
    }
    throw error;
  }
}

/**
 * Imports `file` into `destination` with `mapping`, which is saved as the
 * destination's mapping for next time. A dry run (a check) writes nothing;
 * an import is logged in import_run, and the result has its id.
 */
export async function importCsv(
  sources: ImportSources,
  storage: ResourceStorage,
  file: ImportFile,
  destination: ImportDestination,
  request_mapping: ColumnMapping,
  options: { dryRun: boolean; userId: string },
): Promise<ImportResult & { run_id: number | null }> {
  // Only the destination's fields, so nothing else is saved.
  const mapping: ColumnMapping = Object.fromEntries(
    destination.fields.map((field) => [
      field.key,
      request_mapping[field.key] ?? null,
    ]),
  );
  await sources.importMappings.saveMapping(
    destination.name,
    mapping,
    options.userId,
  );

  if (options.dryRun) {
    const result = await attempt(
      sources,
      storage,
      file,
      destination,
      mapping,
      true,
    );
    return { ...result, run_id: null };
  }

  const run = await sources.importRuns.startRun({
    source: destination.name,
    fileId: file.id,
    fileName: file.fileName,
    startedBy: options.userId,
  });
  try {
    const result = await attempt(
      sources,
      storage,
      file,
      destination,
      mapping,
      false,
    );
    if (result.status === "ok") {
      await sources.importRuns.finishRun(run.id, result.counts);
    } else {
      await sources.importRuns.failRun(
        run.id,
        problemsMessage(result.problems, result.problem_count),
      );
    }
    return { ...result, run_id: run.id };
  } catch (error) {
    await sources.importRuns.failRun(
      run.id,
      error instanceof Error ? error.message : String(error),
    );
    throw error;
  }
}
