import { describe, expect, it } from "vitest";
import { CSV_BOM, csvCell, csvFileName, csvHeader, csvRow } from "./csv";

describe("csvCell", () => {
  it("writes no value as an empty field", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });

  it("writes numbers, dates and links as they are", () => {
    expect(csvCell(-12.5)).toBe("-12.5");
    expect(csvCell("2024-03-04")).toBe("2024-03-04");
    expect(csvCell("https://legiscan.com/TX/bill/SB12/2023")).toBe(
      "https://legiscan.com/TX/bill/SB12/2023",
    );
  });

  it("quotes a field with a comma, a quote or a line break", () => {
    expect(csvCell("Smith, Jane")).toBe('"Smith, Jane"');
    expect(csvCell('The "Save Women\'s Sports" Act')).toBe(
      '"The ""Save Women\'s Sports"" Act"',
    );
    expect(csvCell("First line\nSecond line")).toBe(
      '"First line\nSecond line"',
    );
    expect(csvCell("One\r\nTwo")).toBe('"One\r\nTwo"');
  });

  it("joins a list's items with semicolons, leaving out blank ones", () => {
    expect(csvCell(["Health Care", " Schools ", ""])).toBe(
      "Health Care; Schools",
    );
    expect(csvCell(["Bathrooms, Sports", "Drag"])).toBe(
      '"Bathrooms, Sports; Drag"',
    );
    expect(csvCell([])).toBe("");
  });

  it("keeps text that looks like a formula from running", () => {
    expect(csvCell('=HYPERLINK("https://example.com")')).toBe(
      `"'=HYPERLINK(""https://example.com"")"`,
    );
    expect(csvCell("+1 555 0100")).toBe("'+1 555 0100");
    expect(csvCell("-5")).toBe("'-5");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("\tTabbed")).toBe("'\tTabbed");
    expect(csvCell(["=1+1", "Other"])).toBe("'=1+1; Other");
    // Only at the start, and numbers are numbers.
    expect(csvCell("Up 5 = down 3")).toBe("Up 5 = down 3");
    expect(csvCell(-5)).toBe("-5");
  });
});

describe("csvHeader and csvRow", () => {
  const columns = [
    { key: "caseName", label: "Bill" },
    { key: "categories", label: "Categories, if any" },
    { key: "lastActivityOn", label: "Last activity" },
  ];

  it("writes the labels, then each row's values in the columns' order", () => {
    expect(csvHeader(columns)).toBe(
      'Bill,"Categories, if any",Last activity\r\n',
    );
    expect(
      csvRow(columns, {
        lastActivityOn: "2025-05-01",
        caseName: "TX SB12",
        categories: ["Schools"],
        notAColumn: "left out",
      }),
    ).toBe("TX SB12,Schools,2025-05-01\r\n");
  });

  it("writes a value the row doesn't have as an empty field", () => {
    expect(csvRow(columns, { caseName: "TX SB12" })).toBe("TX SB12,,\r\n");
  });
});

describe("csvFileName", () => {
  it("names the file for the dataset and the day, in UTC", () => {
    expect(
      csvFileName("tfp-bills", new Date("2026-12-19T23:30:00-05:00")),
    ).toBe("tfp-bills-2026-12-20.csv");
  });
});

it("starts with a byte order mark", () => {
  expect(CSV_BOM).toBe("﻿");
});
