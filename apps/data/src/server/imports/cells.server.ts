// How an import reads its cells. Each schema takes a cell's text, trimmed, or
// null when the cell is blank or its field has no column, and checks and
// converts it. The plain ones need a value ("Missing" without one); add
// .nullable() for a field that can be empty.
import * as z from "zod";
import { stateCodeFromName, US_STATE_CODES } from "../../lib/states";

/** Shown with a value, in quotes, so stray spaces and odd characters show. */
const quoted = (value: unknown) => `“${String(value)}”`;

/** Any text. */
export const text = z.string({ error: "Missing" });

/** One of `values`, spelled as they are. */
export function oneOf<const Values extends readonly [string, ...string[]]>(
  values: Values,
) {
  return z.enum(values, {
    error: (issue) =>
      issue.input == null
        ? "Missing"
        : `${quoted(issue.input)} isn't one of: ${values.join(", ")}`,
  });
}

/** A whole number, at least `min`. */
export function integer(min: number) {
  return text.transform((value, context) => {
    const number = /^-?\d+$/.test(value) ? Number(value) : Number.NaN;
    if (!Number.isSafeInteger(number) || number < min) {
      context.addIssue({
        code: "custom",
        message: `${quoted(value)} isn't a whole number${min > 0 ? ` of ${min} or more` : min === 0 ? " of 0 or more" : ""}`,
      });
      return z.NEVER;
    }
    return number;
  });
}

/**
 * A date: 2025-09-19, or 9/19/2025 (month first, as US spreadsheets write
 * it), as YYYY-MM-DD.
 */
export const date = text.transform((value, context) => {
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  const iso = us
    ? `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`
    : value;
  if (!z.iso.date().safeParse(iso).success) {
    context.addIssue({
      code: "custom",
      message: `${quoted(value)} isn't a date like 2025-09-19 or 9/19/2025`,
    });
    return z.NEVER;
  }
  return iso;
});

const webUrl = z.url({ protocol: /^https?$/ });

/**
 * A link to a web page: http or https, nothing else. One typed without its
 * scheme (`docs.legis.wisconsin.gov/...`) gets https://.
 */
export const link = text.transform((value, context) => {
  const result = webUrl.safeParse(
    /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`,
  );
  if (!result.success) {
    context.addIssue({
      code: "custom",
      message: `${quoted(value)} isn't a link to a web page`,
    });
    return z.NEVER;
  }
  return result.data;
});

const STATE_CODES = new Set<string>(US_STATE_CODES);

/** A US state (or DC, or a territory): its name or its postal code, as the code. */
export const usState = text.transform((value, context) => {
  const upper = value.toUpperCase();
  const code = STATE_CODES.has(upper)
    ? (upper as (typeof US_STATE_CODES)[number])
    : stateCodeFromName(value);
  if (!code) {
    context.addIssue({
      code: "custom",
      message: `${quoted(value)} isn't a state's name or postal code`,
    });
    return z.NEVER;
  }
  return code;
});

/**
 * A list in one cell, as its items with duplicates dropped: separated by
 * commas, or one per line (for items that can hold commas, like headlines).
 * A blank cell is an empty list.
 */
export function listOf<Item>(
  item: z.ZodType<Item, string>,
  separator: "comma" | "line",
) {
  return z
    .string()
    .nullable()
    .transform((value) => [
      ...new Set(
        (value ?? "")
          .split(separator === "comma" ? "," : /\r?\n/)
          .map((part) => part.trim())
          .filter(Boolean),
      ),
    ])
    .pipe(z.array(item));
}
