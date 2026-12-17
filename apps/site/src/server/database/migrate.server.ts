// Production migrations: applies the pending migrations in ./drizzle, the same
// ones `pnpm run migrate` (drizzle-kit) applies, with drizzle-orm's own
// migrator, so the production image needs neither drizzle-kit nor
// node_modules. Both record what's applied in the same table
// (drizzle.__drizzle_migrations), so either can follow the other.
//
// Bundled into .output/tools/migrate.mjs by docker/vite.tools.config.mjs and
// run by docker/start.mjs before the server starts. Rejects on failure.
//
// The content migrations only add DQC's content to DQC's database, so the
// site (SITE) goes to Postgres with the connection (see withSiteSetting). An
// unknown SITE stops here, before the server starts.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { siteIdFrom, withSiteSetting } from "../../lib/sites";

const connection_string = process.env.DATABASE_URL;
if (!connection_string) {
  console.error("DATABASE_URL isn't set.");
  process.exit(1);
}

let site: ReturnType<typeof siteIdFrom>;
try {
  site = siteIdFrom(process.env.SITE);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const db = drizzle({ connection: withSiteSetting(connection_string, site) });
console.log(`Migrating the database for ${site}.`);
try {
  await migrate(db, { migrationsFolder: "drizzle" });
  console.log("Migrations are up to date.");
} finally {
  await db.$client.end();
}
