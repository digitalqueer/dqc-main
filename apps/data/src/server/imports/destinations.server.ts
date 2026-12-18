// What a CSV file can be imported into, and how. A destination names its
// fields (the Imports page maps the file's columns to them), checks each
// row's cells, and writes the rows in one transaction. To add one, define it
// with defineDestination (tfp-destinations.server.ts has examples) and add it
// to DESTINATIONS in import.server.ts.
import type * as z from "zod";
import type { ImportRunCounts } from "../repositories/import-runs.repository.server";
import type { TfpArchiveRepository } from "../repositories/tfp-archive.repository.server";

/** The repositories destinations check and write with, from the caller. */
export interface ImportTargets {
  tfpArchive: TfpArchiveRepository;
}

/** A field, as the Imports page shows it. */
export interface ImportField {
  key: string;
  label: string;
  /** What its column should hold, e.g. "A date: 2025-09-19 or 9/19/2025." */
  hint: string;
  /** Whether every row needs a value, so a column has to be picked for it. */
  required: boolean;
}

/** A row of the file, by field key: cells trimmed, null when blank or unmapped. */
export interface FileRow {
  /** Its row number in a spreadsheet, where the header row is 1. */
  number: number;
  values: Record<string, string | null>;
}

/** A row whose cells passed their checks. */
export interface CheckedRow<Row> {
  number: number;
  /** "Row 12 (recEjP5asJ4Een84W)", to start a problem with. */
  label: string;
  row: Row;
}

export interface WriteOptions {
  /** Do everything but commit, to see what an import would change. */
  dryRun: boolean;
}

/** Problems with the rows, one per line, or the write that imports them. */
export type PreparedImport =
  | { problems: string[] }
  | {
      problems: [];
      write: (options: WriteOptions) => Promise<ImportRunCounts>;
    };

export interface ImportDestination {
  /** Its name in import_run and in saved mappings, e.g. "tfp-bills". */
  name: string;
  title: string;
  /** What it fills, for the Imports page. */
  description: string;
  fields: ImportField[];
  /** Checks every row, then returns the problems or the write. */
  prepare(rows: FileRow[], targets: ImportTargets): Promise<PreparedImport>;
}

/** How a field is shown, and how its cells are read (see cells.server.ts). */
interface FieldSpec {
  label: string;
  hint?: string;
  schema: z.ZodType<unknown, string | null>;
}

type FieldValues<Fields extends Record<string, FieldSpec>> = {
  [Key in keyof Fields]: z.output<Fields[Key]["schema"]>;
};

interface DestinationSpec<Fields extends Record<string, FieldSpec>, Row> {
  name: string;
  title: string;
  description: string;
  fields: Fields;
  /**
   * The field that identifies a row's record: no two rows may have the same
   * value in it, and problems name rows by it.
   */
  key: keyof Fields & string;
  /**
   * What's written for a row, from its checked values. `problem` reports
   * one that needs several fields, e.g. a state that doesn't fit the level.
   */
  toRow(
    values: FieldValues<Fields>,
    problem: (field: keyof Fields & string, message: string) => void,
  ): Row;
  /** Problems that need all the rows or the database, e.g. links to records that don't exist. */
  check?(rows: CheckedRow<Row>[], targets: ImportTargets): Promise<string[]>;
  /** Writes the rows in one transaction and returns what changed. */
  write(
    rows: Row[],
    targets: ImportTargets,
    options: WriteOptions,
  ): Promise<ImportRunCounts>;
}

/** A field is required when its schema refuses an empty cell. */
const isRequired = (field: FieldSpec) => !field.schema.safeParse(null).success;

export function defineDestination<
  Fields extends Record<string, FieldSpec>,
  Row,
>(spec: DestinationSpec<Fields, Row>): ImportDestination {
  const entries = Object.entries(spec.fields);
  const fieldLabel = (key: PropertyKey) =>
    typeof key === "string" && key in spec.fields
      ? spec.fields[key].label
      : String(key);

  return {
    name: spec.name,
    title: spec.title,
    description: spec.description,
    fields: entries.map(([key, field]) => ({
      key,
      label: field.label,
      hint: field.hint ?? "",
      required: isRequired(field),
    })),

    async prepare(file_rows, targets) {
      const problems: string[] = [];
      const checked: CheckedRow<Row>[] = [];
      const rows_by_key = new Map<string, number>();

      for (const file_row of file_rows) {
        const key_cell = file_row.values[spec.key];
        const label = `Row ${file_row.number}${key_cell ? ` (${key_cell})` : ""}`;
        const row_problems: string[] = [];

        const values: Record<string, unknown> = {};
        for (const [key, field] of entries) {
          const result = field.schema.safeParse(file_row.values[key] ?? null);
          if (result.success) {
            values[key] = result.data;
          } else {
            for (const issue of result.error.issues) {
              row_problems.push(`${label}: ${field.label}: ${issue.message}`);
            }
          }
        }

        // Duplicates are found whenever the key itself is fine, even in a
        // row with other problems.
        if (spec.key in values) {
          const key = String(values[spec.key]);
          const first = rows_by_key.get(key);
          if (first !== undefined) {
            row_problems.push(
              `${label}: ${fieldLabel(spec.key)} is the same as row ${first}'s`,
            );
          } else {
            rows_by_key.set(key, file_row.number);
          }
        }
        if (row_problems.length > 0) {
          problems.push(...row_problems);
          continue;
        }

        const row = spec.toRow(
          values as FieldValues<Fields>,
          (field, message) =>
            row_problems.push(`${label}: ${fieldLabel(field)}: ${message}`),
        );
        if (row_problems.length > 0) {
          problems.push(...row_problems);
          continue;
        }
        checked.push({ number: file_row.number, label, row });
      }

      if (problems.length === 0 && spec.check) {
        problems.push(...(await spec.check(checked, targets)));
      }
      if (problems.length > 0) return { problems };

      const rows = checked.map((item) => item.row);
      return {
        problems: [],
        write: (options) => spec.write(rows, targets, options),
      };
    },
  };
}
