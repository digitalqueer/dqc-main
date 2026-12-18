// Imports TFP's export into the archive (see import.server.ts), from a folder
// with bills.json, reps.json and newsletters.json:
//
//   pnpm --filter @dqc/data import:tfp data     (dev, with apps/data/.env)
//   npm run import:tfp -- /path/to/folder       (in the production container)
//
// A relative folder is from where the command was run. Prints what changed;
// exits with an error (having written nothing) if the files have problems.
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { db } from "../database/index.server";
import { ImportRunsRepository } from "../repositories/import-runs.repository.server";
import { TfpArchiveRepository } from "../repositories/tfp-archive.repository.server";
import { importTfpArchive } from "./import.server";

const folder = process.argv[2];
if (!folder) {
  console.error(
    "Name the folder with the export: bills.json, reps.json and newsletters.json.",
  );
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL isn't set.");
  process.exit(1);
}

// pnpm runs scripts in the package's folder, and says where it was run in
// INIT_CWD.
const directory = resolve(process.env.INIT_CWD ?? process.cwd(), folder);

async function readJson(name: string): Promise<unknown> {
  const path = join(directory, name);
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new Error(
      `Couldn't read ${path}: ${error instanceof Error ? error.message : error}`,
    );
  }
}

try {
  const sources = {
    tfpArchive: new TfpArchiveRepository(db),
    importRuns: new ImportRunsRepository(db),
  };
  const run = await importTfpArchive(sources, {
    bills: await readJson("bills.json"),
    legislators: await readJson("reps.json"),
    newsletters: await readJson("newsletters.json"),
  });
  console.log(`Imported the TFP archive from ${directory} (run ${run.id}).`);
  for (const { records, ...counts } of run.counts ?? []) {
    const parts = [
      `${counts.added} added`,
      `${counts.changed} changed`,
      ...(counts.removed > 0 ? [`${counts.removed} removed`] : []),
      `${counts.unchanged} unchanged`,
    ];
    console.log(`  ${records}: ${parts.join(", ")}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.$client.end();
}
