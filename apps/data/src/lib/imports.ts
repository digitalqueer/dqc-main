// Client-safe: what the Imports pages and their server functions share. The
// destinations, and how each checks its rows, are in server/imports.
import * as z from "zod";

/** The largest file the Imports page takes: 50 MB. */
export const IMPORT_MAX_BYTES = 50 * 1024 * 1024;

/** Imports are CSV files, stored as this type whatever the browser calls them. */
export const CSV_CONTENT_TYPE = "text/csv";

/** For the file picker. The server checks the name and the content itself. */
export const CSV_ACCEPT = ".csv,text/csv";

/** "pending" from the upload's start until the file is checked as CSV. */
export const IMPORT_FILE_STATUSES = ["pending", "ready"] as const;

export function isCsvFileName(name: string) {
  return /\.csv$/i.test(name.trim());
}

export const importUploadSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine(isCsvFileName, "Only CSV files can be imported."),
  byteSize: z
    .number()
    .int()
    .positive("The file is empty.")
    .max(IMPORT_MAX_BYTES, "The file is over 50 MB."),
});

export const importFileIdSchema = z.object({ id: z.uuid() });

/**
 * Which of a file's columns fills each of a destination's fields, by the
 * field's key, e.g. { caseName: "Case Name" }. A field that's null or left
 * out is empty in every row.
 */
export type ColumnMapping = Record<string, string | null>;

export const importRequestSchema = z.object({
  fileId: z.uuid(),
  destination: z.string().min(1),
  mapping: z.record(z.string(), z.string().nullable()),
});
export type ImportRequest = z.infer<typeof importRequestSchema>;

/** A size for people, e.g. "2.7 MB". */
export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

/** Why a picked file can't be uploaded, or null if it can. */
export function uploadProblem(file: { name: string; size: number }) {
  if (!isCsvFileName(file.name)) {
    return "Only CSV files can be imported. Save it as CSV and upload that.";
  }
  if (file.size === 0) return "The file is empty.";
  if (file.size > IMPORT_MAX_BYTES) {
    return `The file is over ${formatBytes(IMPORT_MAX_BYTES)}.`;
  }
  return null;
}
