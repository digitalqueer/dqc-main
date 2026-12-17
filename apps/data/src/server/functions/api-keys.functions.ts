import { ensure_auth_middleware } from "@dqc/auth/middleware";
import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { apiKeyIdSchema, newApiKeySchema } from "@/lib/api-keys";
import {
  createApiKey as create,
  listApiKeys as list,
  revokeApiKey as revoke,
} from "../api-keys/api-keys.server";

/**
 * Every key (but never a key itself), for the API keys page, with the API's
 * public origin for its example request.
 */
export const listApiKeys = createServerFn({ method: "GET" })
  .middleware([ensure_auth_middleware])
  .handler(async () => ({
    keys: await list(),
    api_origin: process.env.BETTER_AUTH_URL ?? "",
  }));

/** Makes a key, owned by whoever's signed in. Its result is the only time the key is shown. */
export const createApiKey = createServerFn({ method: "POST" })
  .middleware([ensure_auth_middleware])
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
  .middleware([ensure_auth_middleware])
  .validator(apiKeyIdSchema)
  .handler(async ({ data }) => {
    const revoked = await revoke(data.id);
    if (!revoked) throw notFound();
    return revoked;
  });
