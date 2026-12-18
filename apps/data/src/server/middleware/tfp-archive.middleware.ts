import { createMiddleware } from "@tanstack/react-start";
import { db } from "../database/index.server";
import { TfpArchiveRepository } from "../repositories/tfp-archive.repository.server";

export const tfp_archive_middleware = createMiddleware().server(({ next }) => {
  return next({
    context: {
      tfpArchive: new TfpArchiveRepository(db),
    },
  });
});
