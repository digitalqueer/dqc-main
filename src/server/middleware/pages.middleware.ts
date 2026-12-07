import { createMiddleware } from "@tanstack/react-start";
import { db } from "../database/index.server";
import { PagesRepository } from "../repositories/pages.repository.server";

export const pages_middleware = createMiddleware().server(({ next }) => {
  return next({
    context: {
      pages: new PagesRepository(db),
    },
  });
});
