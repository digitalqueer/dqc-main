import { ensure_admin_middleware } from "@dqc/auth/middleware";
import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { apiKeyIdSchema, newApiKeySchema } from "@/lib/api-keys";
import { createApiKey as create } from "@/server/api-keys.server";
import { api_keys_middleware } from "@/server/middleware/api-keys.middleware";

/**
 * Every key (but never a key itself), for the API keys page, with the API's
 * public origin for its example request.
 */
export const listApiKeys = createServerFn({ method: "GET" })
  .middleware([ensure_admin_middleware, api_keys_middleware])
  .handler(async ({ context }) => ({
    keys: await context.apiKeys.listApiKeys(),
    api_origin: process.env.BETTER_AUTH_URL ?? "",
  }));

/**
 * Makes a key, owned by whoever's signed in. Its result is the only time the
 * key is shown. Better Auth's API key plugin makes it, so no repository.
 */
export const createApiKey = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware])
  .validator(newApiKeySchema)
  .handler(({ context, data }) =>
    create({
      name: data.name,
      expires_in_days: data.expires === "never" ? null : Number(data.expires),
      user_id: context.user.id,
    }),
  );

/** Revokes anyone's key: everyone who can sign in manages every key. */
export const revokeApiKey = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, api_keys_middleware])
  .validator(apiKeyIdSchema)
  .handler(async ({ context, data }) => {
    const revoked = await context.apiKeys.deleteApiKey(data.id);
    if (!revoked) throw notFound();
    return revoked;
  });
