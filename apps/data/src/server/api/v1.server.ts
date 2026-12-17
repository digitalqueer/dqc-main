// Server-only: what every /api/v1 route shares. Each request needs an API key
// (see api-keys.server.ts), and every response is JSON in the shape of
// @dqc/data-contract, errors included.
import {
  API_KEY_HEADER,
  type ApiError,
  type ApiErrorCode,
} from "@dqc/data-contract";
import { keys } from "../api-keys/api-keys.server";

const ERROR_STATUS: Record<ApiErrorCode, number> = {
  unauthorized: 401,
  rate_limited: 429,
  not_found: 404,
  bad_request: 400,
  internal_error: 500,
};

/** A JSON response. Nothing is cached: each response depends on a key. */
export function json(body: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(body), { ...init, headers });
}

export function apiError(
  code: ApiErrorCode,
  message: string,
  headers?: HeadersInit,
) {
  const body: ApiError = { error: { code, message } };
  return json(body, { status: ERROR_STATUS[code], headers });
}

/** The response that turns the request away, or null if its key is good. */
async function checkKey(request: Request): Promise<Response | null> {
  const key = request.headers.get(API_KEY_HEADER);
  if (!key) {
    return apiError(
      "unauthorized",
      `Send an API key in the ${API_KEY_HEADER} header. Keys are made on the data platform's API keys page.`,
    );
  }
  const result = await keys.api.verifyApiKey({ body: { key } });
  if (result.valid) return null;

  const error = result.error as {
    code?: string;
    details?: { tryAgainIn?: number };
  } | null;
  if (error?.code === "RATE_LIMITED") {
    const seconds = Math.max(
      1,
      Math.ceil((error.details?.tryAgainIn ?? 1000) / 1000),
    );
    return apiError(
      "rate_limited",
      `This key has made too many requests. Try again in ${seconds} seconds.`,
      { "retry-after": String(seconds) },
    );
  }
  return apiError(
    "unauthorized",
    "That API key doesn't work: it's unknown, revoked or expired.",
  );
}

/**
 * An API route's GET handler: the key is checked first, and a failure
 * becomes a 500 in the contract's shape rather than an HTML error page.
 */
export function apiHandler<Args extends { request: Request }>(
  handler: (args: Args) => Promise<Response>,
) {
  return async (args: Args) => {
    try {
      return (await checkKey(args.request)) ?? (await handler(args));
    } catch (error) {
      console.error(
        `${args.request.method} ${new URL(args.request.url).pathname} failed:`,
        error,
      );
      return apiError(
        "internal_error",
        "The data platform couldn't answer. Try again later.",
      );
    }
  };
}
