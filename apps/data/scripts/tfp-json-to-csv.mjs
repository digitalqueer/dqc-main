// Turns the TFP archive's JSON export (bills.json, reps.json and
// newsletters.json, from TFP's Airtable base) into CSV files for the Imports
// page: legislators.csv, bills.csv and newsletters.csv. Their headers are
// the Airtable fields' names, which the Imports page matches to its fields.
//
//   pnpm --filter @dqc/data tfp:json-to-csv <JSON folder> <CSV folder>
//
// Values are copied as they are: the import checks and cleans them (states
// become postal codes, newsletter links lose subscriber ids, ...). A list
// goes in one cell: record ids and categories separated by commas, headlines
// one per line. A field the script doesn't know stops it, rather than being
// left out of the CSV.
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
if (args.length !== 2) {
  console.error(
    "Usage: pnpm --filter @dqc/data tfp:json-to-csv <JSON folder> <CSV folder>",
  );
  process.exit(1);
}
// pnpm runs the script in apps/data, so relative folders are resolved from
// where the command was run (INIT_CWD), as anyone typing them would expect.
const [from, to] = args.map((folder) =>
  path.resolve(process.env.INIT_CWD ?? process.cwd(), folder),
);

/** A list in one cell. */
const joined = (separator) => (values) =>
  Array.isArray(values) ? values.join(separator) : values;

/** For each file: its JSON, the CSV it becomes, and [header, JSON field, how to write it] per column. */
const FILES = [
  {
    json: "reps.json",
    csv: "legislators.csv",
    columns: [
      ["Record ID", "id"],
      ["Name", "name"],
      ["Political Party", "politicalParty"],
      ["Role", "role"],
      ["Level", "level"],
      ["State", "state"],
      ["District", "district"],
      ["Reelection Date", "reelectionDate"],
      ["LegiScan ID", "legiscanId"],
      ["FollowTheMoney ID", "followTheMoneyId"],
      ["Email", "email"],
      ["Website", "website"],
      ["Facebook", "facebook"],
      ["Twitter", "twitter"],
      ["Capitol Phone Number", "capitolPhoneNumber"],
      ["Capitol Address", "capitolAddress"],
      ["District Phone Number", "districtPhoneNumber"],
      ["District Address", "districtAddress"],
    ],
  },
  {
    json: "bills.json",
    csv: "bills.csv",
    columns: [
      ["Record ID", "id"],
      ["Case Name", "caseName"],
      ["Level", "level"],
      ["State", "state"],
      ["Status", "status"],
      ["Impact", "impact"],
      ["Progress", "progress"],
      ["Categories", "categories", joined(", ")],
      ["Summary", "summary"],
      ["Information Link", "informationLink"],
      ["Last Activity Date", "lastActivityDate"],
      ["Sponsors", "sponsors", joined(",")],
      ["Representatives to Contact", "representativesToContact", joined(",")],
      ["Yea Votes", "yeaVotes", joined(",")],
      ["Nay Votes", "nayVotes", joined(",")],
    ],
  },
  {
    json: "newsletters.json",
    csv: "newsletters.csv",
    columns: [
      ["Date", "date"],
      ["Link", "link"],
      ["Headlines", "description", joined("\n")],
    ],
  },
];

/** One cell: quoted when it holds a comma, a quote or a line break. */
function cell(value) {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

const missing = FILES.map((file) => path.join(from, file.json)).filter(
  (file) => !fs.existsSync(file),
);
if (missing.length > 0) {
  console.error(`Can't find TFP's JSON export:\n  ${missing.join("\n  ")}`);
  process.exit(1);
}

fs.mkdirSync(to, { recursive: true });
for (const file of FILES) {
  const records = JSON.parse(
    fs.readFileSync(path.join(from, file.json), "utf8"),
  );
  if (!Array.isArray(records)) {
    throw new Error(`${file.json} isn't a list of records.`);
  }
  const known = new Set(file.columns.map(([, field]) => field));
  const unknown = new Set(
    records.flatMap((record) =>
      Object.keys(record).filter((field) => !known.has(field)),
    ),
  );
  if (unknown.size > 0) {
    throw new Error(
      `${file.json} has fields this script doesn't know: ${[...unknown].join(", ")}`,
    );
  }

  const lines = [
    file.columns.map(([header]) => cell(header)).join(","),
    ...records.map((record) =>
      file.columns
        .map(([, field, write = (value) => value]) =>
          cell(write(record[field])),
        )
        .join(","),
    ),
  ];
  // A byte order mark, so Excel reads it as UTF-8; CRLF, as CSV's spec has it.
  fs.writeFileSync(path.join(to, file.csv), `﻿${lines.join("\r\n")}\r\n`);
  console.log(`${path.join(to, file.csv)}: ${records.length} rows`);
}
