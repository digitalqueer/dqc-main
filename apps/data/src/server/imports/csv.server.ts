// Reads the CSV files people import: UTF-8 text (a byte order mark is fine),
// commas between cells, double quotes around cells that hold commas, quotes
// or line breaks, and a header row naming the columns. Blank lines are
// skipped. Anything else (another encoding, a binary file, a quote that's
// never closed, a row with more or fewer cells than the header) is refused.
import { CsvError, parse } from "csv-parse/sync";

/** The file isn't a CSV file the import can read. Its message says why. */
export class CsvFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CsvFileError";
  }
}

export interface CsvTable {
  /** The columns' names, from the header row. Columns without one are left out. */
  headers: string[];
  /** Each row's cells, in the same order as `headers`, as written (not trimmed). */
  rows: string[][];
}

/** How many of a column's values the Imports page shows while mapping. */
const SAMPLE_SIZE = 3;
/** Longer sample values are cut short. */
const SAMPLE_LENGTH = 80;

function describe(error: CsvError) {
  switch (error.code) {
    case "CSV_RECORD_INCONSISTENT_FIELDS_LENGTH":
      return `line ${error.lines} has a different number of cells from the header row.`;
    case "CSV_QUOTE_NOT_CLOSED":
      return "a quoted cell is never closed.";
    case "CSV_INVALID_CLOSING_QUOTE":
    case "CSV_NON_TRIMABLE_CHAR_AFTER_CLOSING_QUOTE":
    case "INVALID_OPENING_QUOTE":
      return `line ${error.lines} has a quote in the wrong place. A cell with quotes in it is written in quotes, with each of its quotes doubled.`;
    default:
      return error.message;
  }
}

/** Reads a CSV file's bytes, or throws a CsvFileError saying what's wrong. */
export function readCsv(bytes: Uint8Array): CsvTable {
  let text: string;
  try {
    // Fatal: bytes that aren't UTF-8 are an error, not replacement characters.
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new CsvFileError(
      "It isn't UTF-8 text. Save it as CSV with UTF-8 encoding (“CSV UTF-8” in Excel) and upload it again.",
    );
  }
  if (text.includes("\u0000")) {
    throw new CsvFileError("It isn't a text file.");
  }

  let records: string[][];
  try {
    records = parse(text, { bom: true, skip_empty_lines: true });
  } catch (error) {
    if (error instanceof CsvError) {
      throw new CsvFileError(`It isn't valid CSV: ${describe(error)}`);
    }
    throw error;
  }

  const [header, ...rows] = records;
  if (!header) throw new CsvFileError("It's empty.");
  const names = header.map((name) => name.trim());
  // Spreadsheets often add an unnamed column or two at the end.
  const columns = names.flatMap((name, index) => (name ? [index] : []));
  if (columns.length === 0) {
    throw new CsvFileError(
      "Its first row is blank. It should name the columns.",
    );
  }
  const seen = new Set<string>();
  for (const index of columns) {
    if (seen.has(names[index])) {
      throw new CsvFileError(
        `Two of its columns are named “${names[index]}”. Each column needs its own name.`,
      );
    }
    seen.add(names[index]);
  }

  return {
    headers: columns.map((index) => names[index]),
    rows: rows.map((row) => columns.map((index) => row[index] ?? "")),
  };
}

/** Whether every cell of a row is blank, as at the end of some spreadsheets. */
export function isBlankRow(row: string[]) {
  return row.every((cell) => cell.trim() === "");
}

/** The first few values of each column, for the Imports page, by header. */
export function sampleColumns(table: CsvTable) {
  return Object.fromEntries(
    table.headers.map((header, index) => {
      const values: string[] = [];
      for (const row of table.rows) {
        const value = row[index].trim();
        if (!value) continue;
        values.push(
          value.length > SAMPLE_LENGTH
            ? `${value.slice(0, SAMPLE_LENGTH - 1)}…`
            : value,
        );
        if (values.length === SAMPLE_SIZE) break;
      }
      return [header, values];
    }),
  );
}
