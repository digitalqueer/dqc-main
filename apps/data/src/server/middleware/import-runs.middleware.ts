import { createMiddleware } from "@tanstack/react-start";
import { db } from "../database/index.server";
import { ImportRunsRepository } from "../repositories/import-runs.repository.server";

export const import_runs_middleware = createMiddleware().server(({ next }) => {
  return next({
    context: {
      importRuns: new ImportRunsRepository(db),
    },
  });
});
