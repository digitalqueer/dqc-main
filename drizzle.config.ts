import "dotenv/config";
import { defineConfig } from "drizzle-kit";
import { siteIdFrom, withSiteSetting } from "./src/lib/sites";

// The site goes to Postgres with each connection, for the content migrations
// (see withSiteSetting).
const database_url = process.env.DATABASE_URL;

export default defineConfig({
  out: "./drizzle",
  schema: "./src/server/database/schema.server.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: database_url
      ? withSiteSetting(database_url, siteIdFrom(process.env.SITE))
      : "",
  },
});
