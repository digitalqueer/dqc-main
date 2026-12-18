// Runs a job now and waits for it to finish (see jobs.server.ts):
//
//   pnpm --filter @dqc/data job clean-up     (dev, with apps/data/.env)
//   npm run job -- clean-up                  (in the production container)
//
// Without a name, it lists the jobs. Exits with an error if the run fails, or
// if the job is already running.
import { isJobName, JOBS } from "../../lib/jobs";
import { db } from "../database/index.server";
import { JobRunsRepository } from "../repositories/job-runs.repository.server";
import { runJob } from "./jobs.server";

const name = process.argv[2];
if (!name || !isJobName(name)) {
  if (name) console.error(`There's no job named ${name}.`);
  console.log("Name one of the jobs:");
  for (const job of JOBS) {
    console.log(`  ${job.name}: ${job.description} Runs on "${job.schedule}".`);
  }
  process.exit(name ? 1 : 0);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL isn't set.");
  process.exit(1);
}

try {
  // The run logs how it went (see jobs.server.ts).
  const outcome = await runJob(new JobRunsRepository(db), name, {
    trigger: "cli",
  });
  if (outcome.status === "busy") {
    console.error(`${name} is already running.`);
  }
  if (outcome.status !== "succeeded") process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.$client.end();
}
