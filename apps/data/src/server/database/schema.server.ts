// The data platform's tables. drizzle-kit reads this file to generate the
// migrations in ./drizzle.

// <-- Authentication -->
// Better Auth's tables, from @dqc/auth. Exported here so drizzle-kit's
// migrations create them in this database.
export { account, session, user, verification } from "@dqc/auth/schema";
