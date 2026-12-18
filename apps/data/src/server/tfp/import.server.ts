// Imports TFP's export into the archive's tables (see archive.server.ts for
// the files), in one transaction, and logs the run in import_run.
//
// It can run again with the same files: records that are already there and
// unchanged are left alone, and the run's counts say what changed. A bill's
// sponsors, contacts and votes follow the files, so ones the files no longer
// list are removed; bills, legislators and newsletters are never removed.
import { TFP_ARCHIVE_SOURCE } from "../../lib/tfp";
import type { ImportRun } from "../database/schema.server";
import type { ImportRunsRepository } from "../repositories/import-runs.repository.server";
import type { TfpArchiveRepository } from "../repositories/tfp-archive.repository.server";
import { parseTfpArchive, type TfpArchiveFiles } from "./archive.server";

interface TfpImportSources {
  tfpArchive: TfpArchiveRepository;
  importRuns: ImportRunsRepository;
}

/**
 * Checks TFP's export and writes it to the archive, logging the run. Returns
 * the finished run; throws (after logging it as failed) if the files have
 * problems or the write fails, in which case nothing was written.
 */
export async function importTfpArchive(
  { tfpArchive, importRuns }: TfpImportSources,
  files: TfpArchiveFiles,
): Promise<ImportRun> {
  const run = await importRuns.startRun(TFP_ARCHIVE_SOURCE);
  try {
    const archive = parseTfpArchive(files);
    const counts = await tfpArchive.writeArchive(archive);
    return (await importRuns.finishRun(run.id, counts)) ?? run;
  } catch (error) {
    await importRuns.failRun(
      run.id,
      error instanceof Error ? error.message : String(error),
    );
    throw error;
  }
}
