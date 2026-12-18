import { createMiddleware } from "@tanstack/react-start";
import { db } from "../database/index.server";
import { ApiKeysRepository } from "../repositories/api-keys.repository.server";

export const api_keys_middleware = createMiddleware().server(({ next }) => {
  return next({
    context: {
      apiKeys: new ApiKeysRepository(db),
    },
  });
});
