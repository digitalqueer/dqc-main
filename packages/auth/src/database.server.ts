// The package's own connection to the app's database (DATABASE_URL), for
// Better Auth. The middleware and server functions here import the auth
// instance directly, so it can't take the app's client. Connections open as
// they're needed, and sign-in needs few of them.
import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { relations } from "./relations.server";

export const db = drizzle({
  connection: {
    connectionString: process.env.DATABASE_URL ?? "",
    max: 5,
    // Idle connections don't keep the process running, so it exits as soon
    // as the server closes on shutdown.
    allowExitOnIdle: true,
  },
  relations,
});
