// The Nitro task behind every job: vite.config.ts registers it under each
// job's name and schedules it by the job's schedule. Nitro runs one at a time
// per task in this process; jobs.server.ts's lock covers the rest.
//
// Nitro bundles this apart from the app's server code, so scheduled runs use
// a database pool of their own, opened at the first one. Runs coordinate
// through the database, so that's no matter.
import { defineTask } from "nitro/task";
import { isJobName } from "../../lib/jobs";
import { db } from "../database/index.server";
import { JobRunsRepository } from "../repositories/job-runs.repository.server";
import { runJob } from "./jobs.server";

export default defineTask({
  async run({ name }) {
    if (!isJobName(name)) throw new Error(`There's no job named ${name}.`);
    const outcome = await runJob(new JobRunsRepository(db), name, {
      trigger: "schedule",
    });
    if (outcome.status === "busy") {
      console.log(
        `Job ${name} is already running; skipped this scheduled run.`,
      );
    } else if (outcome.status === "already_ran") {
      console.log(
        `Job ${name} already ran this minute; skipped this scheduled run.`,
      );
    }
    return { result: outcome };
  },
});
