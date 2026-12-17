// Server-only: API keys for /api/v1, made with Better Auth's API key plugin.
//
// `keys` is a Better Auth instance of its own, used only from server code:
// it isn't mounted at /api/auth, so the plugin's HTTP routes aren't served
// (they'd let each person manage only the keys they made, and the API keys
// page manages everyone's). Signing in stays with @dqc/auth's instance.
import { apiKey as apiKeyPlugin } from "@better-auth/api-key";
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { betterAuth } from "better-auth";
import { desc, eq } from "drizzle-orm";
import { API_KEY_NAME_MAX_LENGTH } from "../../lib/api-keys";
import { db } from "../database/index.server";
import {
  account,
  apiKey,
  session,
  user,
  verification,
} from "../database/schema.server";

/** The start of every key, so one that leaks is easy to recognize. */
export const API_KEY_PREFIX = "dqcd_";

/**
 * Each key's limit: generous for a site that caches what it reads, while
 * still stopping a leaked key from hammering the database.
 */
export const API_KEY_RATE_LIMIT = {
  timeWindow: 60 * 1000,
  maxRequests: 600,
};

export const keys = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    // Better Auth checks that its own tables are there too. The plugin's
    // model is "apikey".
    schema: { user, session, account, verification, apikey: apiKey },
  }),
  plugins: [
    apiKeyPlugin({
      defaultPrefix: API_KEY_PREFIX,
      requireName: true,
      maximumNameLength: API_KEY_NAME_MAX_LENGTH,
      // The prefix and 6 more characters, shown to tell keys apart.
      startingCharactersConfig: {
        charactersLength: API_KEY_PREFIX.length + 6,
      },
      rateLimit: { enabled: true, ...API_KEY_RATE_LIMIT },
    }),
  ],
});

/** Every key, newest first, with who made it. Never the keys themselves. */
export async function listApiKeys() {
  return db
    .select({
      id: apiKey.id,
      name: apiKey.name,
      start: apiKey.start,
      createdBy: user.name,
      createdAt: apiKey.createdAt,
      lastRequest: apiKey.lastRequest,
      expiresAt: apiKey.expiresAt,
      enabled: apiKey.enabled,
    })
    .from(apiKey)
    .leftJoin(user, eq(user.id, apiKey.referenceId))
    .orderBy(desc(apiKey.createdAt));
}

/**
 * Makes a key for `user_id`. The result has the key itself, which is never
 * shown again.
 */
export async function createApiKey({
  name,
  expires_in_days,
  user_id,
}: {
  name: string;
  expires_in_days: number | null;
  user_id: string;
}) {
  const created = await keys.api.createApiKey({
    body: {
      name,
      userId: user_id,
      ...(expires_in_days ? { expiresIn: expires_in_days * 24 * 60 * 60 } : {}),
    },
  });
  return {
    id: created.id,
    name: created.name ?? name,
    key: created.key,
    expiresAt: created.expiresAt,
  };
}

/** Deletes a key, so it stops working at once. Returns its name, or null if it's gone. */
export async function revokeApiKey(id: string) {
  const [revoked] = await db
    .delete(apiKey)
    .where(eq(apiKey.id, id))
    .returning({ name: apiKey.name });
  return revoked ? { name: revoked.name ?? "the key" } : null;
}
