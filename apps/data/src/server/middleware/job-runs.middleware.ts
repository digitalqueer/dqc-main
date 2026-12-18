import { createMiddleware } from "@tanstack/react-start";
import { db } from "../database/index.server";
import { JobRunsRepository } from "../repositories/job-runs.repository.server";

export const job_runs_middleware = createMiddleware().server(({ next }) => {
  return next({
    context: {
      jobRuns: new JobRunsRepository(db),
    },
  });
});
