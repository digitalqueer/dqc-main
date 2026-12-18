import { createMiddleware } from "@tanstack/react-start";
import { db } from "../database/index.server";
import { ImportMappingsRepository } from "../repositories/import-mappings.repository.server";

export const import_mappings_middleware = createMiddleware().server(
  ({ next }) => {
    return next({
      context: {
        importMappings: new ImportMappingsRepository(db),
      },
    });
  },
);
