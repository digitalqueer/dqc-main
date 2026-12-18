// What Postgres said when a query failed. Drizzle wraps the driver's error,
// so the code is on one of the error's causes.

/** Postgres's error codes this app tells apart. */
export const PG_UNIQUE_VIOLATION = "23505";
export const PG_FOREIGN_KEY_VIOLATION = "23503";

/** The Postgres error behind `error`, with its code and constraint, or null. */
export function findDatabaseError(error: unknown) {
  for (let item = error, depth = 0; item && depth < 5; depth += 1) {
    if (
      typeof item === "object" &&
      "code" in item &&
      typeof item.code === "string" &&
      /^[0-9A-Z]{5}$/.test(item.code)
    ) {
      const constraint =
        "constraint" in item && typeof item.constraint === "string"
          ? item.constraint
          : null;
      return { code: item.code, constraint };
    }
    item = item instanceof Error ? item.cause : null;
  }
  return null;
}
