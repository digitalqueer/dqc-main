// The site this deployment serves (see lib/sites.ts), on the server and in the
// browser. The server reads SITE; the page carries it to the browser as
// <html data-site>, so both render the same thing.
import { createIsomorphicFn } from "@tanstack/react-start";
import { getServerEnv } from "@/server/env.server";
import {
  DEFAULT_SITE_ID,
  isSiteId,
  SITES,
  type Site,
  siteIdFrom,
} from "./sites";

export const getSite = createIsomorphicFn()
  .server((): Site => SITES[siteIdFrom(getServerEnv().site)])
  .client((): Site => {
    const id = document.documentElement.dataset.site ?? "";
    return SITES[isSiteId(id) ? id : DEFAULT_SITE_ID];
  });

/** A browser title: the page's name, then the site's. */
export const siteTitle = (title: string) => `${title} - ${getSite().name}`;
