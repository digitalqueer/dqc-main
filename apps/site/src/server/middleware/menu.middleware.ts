import { createMiddleware } from "@tanstack/react-start";
import { db } from "../database/index.server";
import { MenuRepository } from "../repositories/menu.repository.server";

export const menu_middleware = createMiddleware().server(({ next }) => {
  return next({
    context: {
      menu: new MenuRepository(db),
    },
  });
});
