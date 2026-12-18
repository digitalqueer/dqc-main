import { createMiddleware } from "@tanstack/react-start";
import { db } from "../database/index.server";
import { NewsletterArchiveRepository } from "../repositories/newsletter-archive.repository.server";

export const newsletter_archive_middleware = createMiddleware().server(
  ({ next }) => {
    return next({
      context: {
        newsletterArchive: new NewsletterArchiveRepository(db),
      },
    });
  },
);
