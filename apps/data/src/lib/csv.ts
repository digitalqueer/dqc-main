// A dataset as a CSV file (RFC 4180), for people to open in a spreadsheet:
// a header row of the columns' labels, then a line for each row. The download
// (server/datasets/download.server.ts) writes it a batch of rows at a time.
import type { CellValue, DatasetColumn } from "@dqc/data-contract";

/** Starts the file, so Excel reads it as UTF-8 (accents and all). */
export const CSV_BOM = "﻿";

/** Between a list's items, in its one cell, e.g. "Health Care; Schools". */
export const CSV_LIST_SEPARATOR = "; ";

/**
 * How a spreadsheet tells a formula: text that starts with one of these runs
 * when the file is opened (e.g. "=HYPERLINK(…)"), so it gets a ' first, which
 * keeps it text.
 */
const FORMULA_START = /^[=+\-@\t\r]/;

/** A field, quoted when it holds a quote, a comma or a line break. */
function field(text: string) {
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Text that a spreadsheet won't take for a formula, as a field. */
function textField(text: string) {
  return field(FORMULA_START.test(text) ? `'${text}` : text);
}

/**
 * A cell as a field: empty for no value, a number as it is, a list's items
 * joined by "; ", and text (dates are YYYY-MM-DD, links whole) as it is.
 */
export function csvCell(value: CellValue | undefined) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    return textField(
      value
        .map((item) => item.trim())
        .filter(Boolean)
        .join(CSV_LIST_SEPARATOR),
    );
  }
  return textField(value);
}

const line = (fields: string[]) => `${fields.join(",")}\r\n`;

/** The header row: each column's label, e.g. "Last activity". */
export const csvHeader = (columns: readonly Pick<DatasetColumn, "label">[]) =>
  line(columns.map(({ label }) => textField(label)));

/** A row's line: its value for each column, in the columns' order. */
export const csvRow = (
  columns: readonly Pick<DatasetColumn, "key">[],
  row: Readonly<Record<string, CellValue | undefined>>,
) => line(columns.map(({ key }) => csvCell(row[key])));

/** The file's name: the dataset and the day, e.g. tfp-bills-2026-12-19.csv. */
export const csvFileName = (dataset_id: string, date: Date) =>
  `${dataset_id}-${date.toISOString().slice(0, 10)}.csv`;
