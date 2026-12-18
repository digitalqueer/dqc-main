// Server-only (the `.server.ts` suffix makes the build reject client imports).
//
// Env is read on every call, never at module scope, so a module-level read can
// never be inlined into a client bundle or evaluated before the process env is set.

// Loads .env (if there is one) into process.env, without overriding what's
// already set. The database module does the same; this makes sure it has
// happened however this module is reached first.
import "dotenv/config";

/** The origin of a URL, or null if it isn't one. */
function originOf(value: string | undefined) {
  try {
    return value ? new URL(value).origin : null;
  } catch {
    return null;
  }
}

export function getServerEnv() {
  return {
    // Where the public reaches the app, e.g. https://data.dqc.dev, for the
    // links to its public pages (the newsletter archive's). Sign-in uses the
    // same setting.
    origin: originOf(process.env.BETTER_AUTH_URL) ?? "http://localhost:3001",
    // The resources bucket, which holds the CSV files uploaded for import.
    // Any S3-compatible service works; set S3_ENDPOINT for one that isn't AWS
    // (R2, MinIO, RustFS, ...). Without S3_ACCESS_KEY_ID, the AWS SDK's usual
    // credential chain is used (AWS_* env vars, a shared profile, or an
    // instance/task role).
    s3: {
      bucket: process.env.S3_BUCKET ?? "",
      region: process.env.S3_REGION || "us-east-1",
      endpoint: process.env.S3_ENDPOINT || undefined,
      // Where browsers reach the bucket, when that differs from S3_ENDPOINT
      // (e.g. in Docker: the server uses http://rustfs:9000, the browser
      // http://localhost:9000). Upload URLs are signed for this host.
      publicEndpoint: process.env.S3_PUBLIC_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
    },
  };
}
