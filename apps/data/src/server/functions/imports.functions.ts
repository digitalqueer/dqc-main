import { ensure_admin_middleware } from "@dqc/auth/middleware";
import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import { v7 as uuidv7 } from "uuid";
import {
  CSV_CONTENT_TYPE,
  type ImportRequest,
  importFileIdSchema,
  importRequestSchema,
  importUploadSchema,
} from "@/lib/imports";
import {
  CsvFileError,
  isBlankRow,
  readCsv,
  sampleColumns,
} from "@/server/imports/csv.server";
import {
  DESTINATIONS,
  findDestination,
  type ImportSources,
  importCsv,
  suggestMapping,
  toImportRunView,
} from "@/server/imports/import.server";
import { import_files_middleware } from "@/server/middleware/import-files.middleware";
import { import_mappings_middleware } from "@/server/middleware/import-mappings.middleware";
import { import_runs_middleware } from "@/server/middleware/import-runs.middleware";
import { tfp_archive_middleware } from "@/server/middleware/tfp-archive.middleware";
import type { ImportFilesRepository } from "@/server/repositories/import-files.repository.server";
import {
  getResourceStorage,
  type ResourceStorage,
  requireResourceStorage,
  storageError,
} from "@/server/storage.server";

/** Uploads not finished within this long are treated as abandoned. */
const ABANDONED_UPLOAD_MS = 24 * 60 * 60 * 1000;

/** How many of a file's imports its page lists. */
const FILE_RUNS = 10;

/**
 * Removes a few abandoned uploads (the browser got a URL but never finished),
 * objects first. Best effort: a failure here never blocks a new upload.
 */
async function cleanUpAbandonedUploads(
  repo: ImportFilesRepository,
  storage: ResourceStorage,
) {
  try {
    const stale = await repo.listStalePendingFiles(
      new Date(Date.now() - ABANDONED_UPLOAD_MS),
      20,
    );
    for (const file of stale) {
      await storage.delete(file.storageKey);
      await repo.deleteFile(file.id);
    }
  } catch (error) {
    console.error("Couldn't clean up abandoned import uploads.", error);
  }
}

/** The Imports page: the uploaded files, and what's missing from the setup. */
export const getImports = createServerFn({ method: "GET" })
  .middleware([ensure_admin_middleware, import_files_middleware])
  .handler(async ({ context }) => {
    const { storage, missing } = getResourceStorage();
    const files = await context.importFiles.listReadyFiles();
    return {
      files: files.map((file) => ({
        id: file.id,
        fileName: file.fileName,
        byteSize: file.byteSize,
        rowCount: file.rowCount ?? 0,
        columnCount: file.headers?.length ?? 0,
        uploadedBy: file.uploadedByName,
        createdAt: file.createdAt,
      })),
      setup: { can_upload: storage !== null, missing_storage: missing },
    };
  });

/**
 * Step 1 of an upload: records it and returns a presigned URL. The browser
 * PUTs the file there directly, as text/csv, then calls `completeImportUpload`.
 */
export const createImportUpload = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, import_files_middleware])
  .validator(importUploadSchema)
  .handler(async ({ context, data }) => {
    const storage = requireResourceStorage();
    await cleanUpAbandonedUploads(context.importFiles, storage);

    // Keys are generated here, never taken from the file name.
    const id = uuidv7();
    const storage_key = `imports/${id}.csv`;
    let upload_url: string;
    try {
      upload_url = await storage.presignUpload(
        storage_key,
        CSV_CONTENT_TYPE,
        data.byteSize,
      );
    } catch (error) {
      throw storageError(error);
    }
    await context.importFiles.createPendingFile({
      id,
      storageKey: storage_key,
      fileName: data.fileName,
      byteSize: data.byteSize,
      uploadedBy: context.user.id,
    });
    return { id, upload_url, content_type: CSV_CONTENT_TYPE };
  });

/**
 * Step 2: checks that the file arrived as promised (size and type) and that
 * it's a CSV file the import can read, then lists it. Anything else is
 * discarded, with an error saying why.
 */
export const completeImportUpload = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, import_files_middleware])
  .validator(importFileIdSchema)
  .handler(async ({ context, data }) => {
    const storage = requireResourceStorage();
    const file = await context.importFiles.getFile(data.id);
    if (!file) throw notFound();
    if (file.status === "ready") return { id: file.id };

    /** Deletes the upload, and returns the error to throw. */
    const discard = async (status: number, message: string) => {
      try {
        await storage.delete(file.storageKey);
      } catch (error) {
        console.error("Couldn't delete a refused upload.", error);
      }
      await context.importFiles.deleteFile(file.id);
      setResponseStatus(status);
      return new Error(message);
    };

    let stored: Awaited<ReturnType<ResourceStorage["head"]>>;
    let bytes: Uint8Array | null = null;
    try {
      stored = await storage.head(file.storageKey);
      if (stored) bytes = await storage.read(file.storageKey);
    } catch (error) {
      throw storageError(error);
    }
    if (!stored || !bytes) {
      throw await discard(
        409,
        "The file never reached storage. Try uploading it again.",
      );
    }
    const stored_type = stored.contentType.split(";")[0].trim().toLowerCase();
    if (
      stored.byteSize !== file.byteSize ||
      bytes.byteLength !== file.byteSize ||
      stored_type !== CSV_CONTENT_TYPE
    ) {
      throw await discard(
        400,
        "The uploaded file didn't match what was expected, so it was discarded.",
      );
    }

    try {
      const table = readCsv(bytes);
      await context.importFiles.markFileReady(file.id, {
        headers: table.headers,
        rowCount: table.rows.filter((row) => !isBlankRow(row)).length,
        sample: sampleColumns(table),
      });
    } catch (error) {
      if (error instanceof CsvFileError) {
        throw await discard(
          400,
          `${file.fileName} can't be imported. ${error.message}`,
        );
      }
      throw error;
    }
    return { id: file.id };
  });

/** Gives up on an unfinished upload (e.g. the PUT failed). Safe to call twice. */
export const cancelImportUpload = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, import_files_middleware])
  .validator(importFileIdSchema)
  .handler(async ({ context, data }) => {
    const file = await context.importFiles.getFile(data.id);
    if (file?.status !== "pending") return { success: true };
    const { storage } = getResourceStorage();
    try {
      // A partial PUT never creates an object, but a finished one might exist.
      await storage?.delete(file.storageKey);
    } catch (error) {
      // Left for the abandoned-upload cleanup to retry.
      console.error("Couldn't delete a cancelled upload.", error);
      return { success: true };
    }
    await context.importFiles.deleteFile(file.id);
    return { success: true };
  });

/** Deletes a file from the bucket and the list. Its imports keep its name. */
export const deleteImportFile = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware, import_files_middleware])
  .validator(importFileIdSchema)
  .handler(async ({ context, data }) => {
    const file = await context.importFiles.getFile(data.id);
    if (!file) return { success: true };
    const storage = requireResourceStorage();
    try {
      await storage.delete(file.storageKey);
    } catch (error) {
      throw storageError(error);
    }
    await context.importFiles.deleteFile(file.id);
    return { success: true };
  });

/**
 * A file's page: what it holds, the destinations with a starting mapping for
 * each, which destination to start with, and the file's imports so far.
 */
export const getImportFile = createServerFn({ method: "GET" })
  .middleware([
    ensure_admin_middleware,
    import_files_middleware,
    import_mappings_middleware,
    import_runs_middleware,
  ])
  .validator(importFileIdSchema)
  .handler(async ({ context, data }) => {
    const file = await context.importFiles.getFile(data.id);
    if (file?.status !== "ready") throw notFound();
    const [saved, runs] = await Promise.all([
      context.importMappings.listMappings(),
      context.importRuns.listRecent(FILE_RUNS, file.id),
    ]);
    const headers = file.headers ?? [];
    const suggestions = DESTINATIONS.map((destination) => ({
      destination,
      ...suggestMapping(destination, headers, saved[destination.name]),
    }));
    // The one it was last imported into, or else the one whose fields match
    // the most of its columns.
    const last = runs.find((run) => findDestination(run.source))?.source;
    const best = suggestions.reduce((a, b) => (b.matched > a.matched ? b : a));

    return {
      file: {
        id: file.id,
        fileName: file.fileName,
        byteSize: file.byteSize,
        rowCount: file.rowCount ?? 0,
        headers,
        sample: file.sample ?? {},
        uploadedBy: file.uploadedByName,
        createdAt: file.createdAt,
      },
      destinations: suggestions.map(({ destination, mapping }) => ({
        name: destination.name,
        title: destination.title,
        description: destination.description,
        fields: destination.fields,
        mapping,
      })),
      default_destination: last ?? best.destination.name,
      runs: runs.map(toImportRunView),
    };
  });

const IMPORT_MIDDLEWARE = [
  ensure_admin_middleware,
  import_files_middleware,
  import_mappings_middleware,
  import_runs_middleware,
  tfp_archive_middleware,
] as const;

/** The file and destination a request names, or a 404 or 400. */
async function findImport(
  files: ImportFilesRepository,
  { fileId, destination: name }: ImportRequest,
) {
  const file = await files.getFile(fileId);
  if (file?.status !== "ready") throw notFound();
  const destination = findDestination(name);
  if (!destination) {
    setResponseStatus(400);
    throw new Error(`There's no destination named ${name}.`);
  }
  return { file, destination };
}

/**
 * Checks an import without writing anything: the problems with the file's
 * rows, or how many records it would add, change and remove.
 */
export const checkImport = createServerFn({ method: "POST" })
  .middleware(IMPORT_MIDDLEWARE)
  .validator(importRequestSchema)
  .handler(async ({ context, data }) => {
    const storage = requireResourceStorage();
    const { file, destination } = await findImport(context.importFiles, data);
    const sources: ImportSources = context;
    return importCsv(sources, storage, file, destination, data.mapping, {
      dryRun: true,
      userId: context.user.id,
    });
  });

/** Imports a file into a destination, and logs the run. */
export const runImport = createServerFn({ method: "POST" })
  .middleware(IMPORT_MIDDLEWARE)
  .validator(importRequestSchema)
  .handler(async ({ context, data }) => {
    const storage = requireResourceStorage();
    const { file, destination } = await findImport(context.importFiles, data);
    const sources: ImportSources = context;
    return importCsv(sources, storage, file, destination, data.mapping, {
      dryRun: false,
      userId: context.user.id,
    });
  });
