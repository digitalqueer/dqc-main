import { createMiddleware } from "@tanstack/react-start";
import { db } from "../database/index.server";
import { ImportFilesRepository } from "../repositories/import-files.repository.server";

export const import_files_middleware = createMiddleware().server(({ next }) => {
  return next({
    context: {
      importFiles: new ImportFilesRepository(db),
    },
  });
});
