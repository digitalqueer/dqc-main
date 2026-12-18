// The TFP archive's destinations: its legislators, its bills (with who
// sponsored them, who to contact, and the votes), and its newsletters. Their
// columns are the fields of TFP's Airtable base, and their records keep its
// record ids. Import the legislators before the bills, which list them.
//
// Records are added and updated, never removed: a file without some of them
// leaves those as they are. A bills import replaces the sponsors, contacts
// and votes of the bills in its file.
import {
  TFP_BILL_CATEGORIES,
  TFP_BILL_IMPACTS,
  TFP_BILL_PROGRESS,
  TFP_BILL_STATUSES,
  TFP_DESTINATIONS,
  TFP_LEVELS,
  TFP_PARTIES,
  TFP_ROLES,
} from "../../lib/tfp";
import type { NewTfpBill } from "../database/schema.server";
import type { TfpArchiveRows } from "../repositories/tfp-archive.repository.server";
import {
  date,
  integer,
  link,
  listOf,
  oneOf,
  text,
  usState,
} from "./cells.server";
import { defineDestination } from "./destinations.server";

const AIRTABLE_ID = /^rec[A-Za-z0-9]{14}$/;

/** An Airtable record id, e.g. rec00Mxs7LbOAna9e. */
const recordId = text.refine((value) => AIRTABLE_ID.test(value), {
  error: (issue) =>
    `“${String(issue.input)}” isn't an Airtable record id, like rec00Mxs7LbOAna9e`,
});

const oneOfHint = (values: readonly string[]) =>
  `One of: ${values.join(", ")}.`;
const DATE_HINT = "A date: 2025-09-19 or 9/19/2025.";
const LINK_HINT = "A link to a web page. https:// is added if it's missing.";
const LEGISLATORS_HINT =
  "Legislators' record ids, separated by commas. They have to be imported already.";

/**
 * Mailchimp adds the subscriber's id (`e=`) to the links in its emails, and
 * some of the export's links came from one. It identifies who received that
 * copy, and the archived page doesn't need it.
 */
export function withoutSubscriberId(value: string) {
  const url = new URL(value);
  url.searchParams.delete("e");
  return url.toString();
}

export const tfpLegislators = defineDestination({
  name: TFP_DESTINATIONS.legislators,
  title: "TFP legislators",
  description:
    "The seats in state legislatures and Congress that the TFP archive's bills list, and who held them.",
  key: "id",
  fields: {
    id: {
      label: "Record ID",
      hint: "The legislator's Airtable record id, e.g. rec00Mxs7LbOAna9e. Bills list legislators by it.",
      schema: recordId,
    },
    name: { label: "Name", schema: text },
    party: {
      label: "Political Party",
      hint: oneOfHint(TFP_PARTIES),
      schema: oneOf(TFP_PARTIES),
    },
    role: {
      label: "Role",
      hint: oneOfHint(TFP_ROLES),
      schema: oneOf(TFP_ROLES),
    },
    level: {
      label: "Level",
      hint: oneOfHint(TFP_LEVELS),
      schema: oneOf(TFP_LEVELS),
    },
    state: {
      label: "State",
      hint: "The state they represent, in Congress too: its name or postal code.",
      schema: usState,
    },
    district: { label: "District", schema: text },
    reelectionOn: {
      label: "Reelection Date",
      hint: DATE_HINT,
      schema: date.nullable(),
    },
    legiscanId: {
      label: "LegiScan ID",
      hint: "Their id at LegiScan: a whole number.",
      schema: integer(1).nullable(),
    },
    followTheMoneyId: {
      label: "FollowTheMoney ID",
      hint: "Their id at FollowTheMoney.org: a whole number. 0 means they have none.",
      schema: integer(0).nullable(),
    },
    email: { label: "Email", schema: text.nullable() },
    website: { label: "Website", hint: LINK_HINT, schema: link.nullable() },
    facebook: { label: "Facebook", schema: text.nullable() },
    twitter: { label: "Twitter", schema: text.nullable() },
    capitolPhone: { label: "Capitol Phone Number", schema: text.nullable() },
    capitolAddress: { label: "Capitol Address", schema: text.nullable() },
    districtPhone: { label: "District Phone Number", schema: text.nullable() },
    districtAddress: { label: "District Address", schema: text.nullable() },
  },
  toRow: (values) => ({
    ...values,
    followTheMoneyId: values.followTheMoneyId || null,
  }),
  write: (rows, { tfpArchive }, options) =>
    tfpArchive.writeLegislators(rows, options),
});

/** A bill, and the legislators it lists. */
interface BillRow {
  bill: NewTfpBill;
  sponsors: string[];
  contacts: string[];
  yeaVotes: string[];
  nayVotes: string[];
}

/** The lists of legislators a bill row has, with their fields' labels. */
const LEGISLATOR_LISTS = [
  ["sponsors", "Sponsors"],
  ["contacts", "Representatives to Contact"],
  ["yeaVotes", "Yea Votes"],
  ["nayVotes", "Nay Votes"],
] as const;

export const tfpBills = defineDestination({
  name: TFP_DESTINATIONS.bills,
  title: "TFP bills",
  description:
    "The bills the TFP archive tracked, with who sponsored them, who TFP asked people to contact, and how legislators voted. Import the legislators first.",
  key: "id",
  fields: {
    id: {
      label: "Record ID",
      hint: "The bill's Airtable record id, e.g. recEjP5asJ4Een84W.",
      schema: recordId,
    },
    caseName: {
      label: "Case Name",
      hint: "The state's postal code and the bill's number, e.g. MA H551.",
      schema: text,
    },
    level: {
      label: "Level",
      hint: oneOfHint(TFP_LEVELS),
      schema: oneOf(TFP_LEVELS),
    },
    state: {
      label: "State",
      hint: "A state's name or postal code. National (or blank) for a bill in Congress.",
      schema: text.nullable(),
    },
    status: {
      label: "Status",
      hint: oneOfHint(TFP_BILL_STATUSES),
      schema: oneOf(TFP_BILL_STATUSES),
    },
    impact: {
      label: "Impact",
      hint: oneOfHint(TFP_BILL_IMPACTS),
      schema: oneOf(TFP_BILL_IMPACTS),
    },
    progress: {
      label: "Progress",
      hint: oneOfHint(TFP_BILL_PROGRESS),
      schema: oneOf(TFP_BILL_PROGRESS),
    },
    categories: {
      label: "Categories",
      hint: `Separated by commas, each one of: ${TFP_BILL_CATEGORIES.join(", ")}.`,
      schema: listOf(oneOf(TFP_BILL_CATEGORIES), "comma"),
    },
    summary: { label: "Summary", schema: text.nullable() },
    informationUrl: {
      label: "Information Link",
      hint: "The bill's page, usually on LegiScan.",
      schema: link,
    },
    lastActivityOn: {
      label: "Last Activity Date",
      hint: DATE_HINT,
      schema: date,
    },
    sponsors: {
      label: "Sponsors",
      hint: LEGISLATORS_HINT,
      schema: listOf(recordId, "comma"),
    },
    contacts: {
      label: "Representatives to Contact",
      hint: LEGISLATORS_HINT,
      schema: listOf(recordId, "comma"),
    },
    yeaVotes: {
      label: "Yea Votes",
      hint: LEGISLATORS_HINT,
      schema: listOf(recordId, "comma"),
    },
    nayVotes: {
      label: "Nay Votes",
      hint: LEGISLATORS_HINT,
      schema: listOf(recordId, "comma"),
    },
  },
  toRow: (values, problem): BillRow => {
    let state: NewTfpBill["state"] = null;
    if (values.level === "National") {
      if (values.state !== null && values.state !== "National") {
        problem(
          "state",
          `A national bill's state is “${values.state}”, not National`,
        );
      }
    } else if (values.state === null) {
      problem("state", "Missing");
    } else {
      const result = usState.safeParse(values.state);
      if (result.success) state = result.data;
      else problem("state", result.error.issues[0].message);
    }

    const nays = new Set(values.nayVotes);
    for (const id of values.yeaVotes) {
      if (nays.has(id)) problem("yeaVotes", `${id} also voted nay`);
    }

    return {
      bill: {
        id: values.id,
        caseName: values.caseName,
        level: values.level,
        state,
        status: values.status,
        impact: values.impact,
        progress: values.progress,
        categories: values.categories,
        summary: values.summary,
        informationUrl: values.informationUrl,
        lastActivityOn: values.lastActivityOn,
      },
      sponsors: values.sponsors,
      contacts: values.contacts,
      yeaVotes: values.yeaVotes,
      nayVotes: values.nayVotes,
    };
  },
  async check(rows, { tfpArchive }) {
    const listed = new Set(
      rows.flatMap(({ row }) => LEGISLATOR_LISTS.flatMap(([key]) => row[key])),
    );
    const known = await tfpArchive.findLegislatorIds([...listed]);
    const problems: string[] = [];
    for (const { label, row } of rows) {
      for (const [key, field] of LEGISLATOR_LISTS) {
        for (const id of row[key]) {
          if (!known.has(id)) {
            problems.push(
              `${label}: ${field}: ${id} isn't one of the archive's legislators. Import the legislators first.`,
            );
          }
        }
      }
    }
    return problems;
  },
  write(rows, { tfpArchive }, options) {
    const archive: TfpArchiveRows["bills"] = {
      bills: rows.map((row) => row.bill),
      links: rows.flatMap(({ bill, sponsors, contacts }) => [
        ...sponsors.map((legislatorId) => ({
          billId: bill.id,
          legislatorId,
          role: "sponsor" as const,
        })),
        ...contacts.map((legislatorId) => ({
          billId: bill.id,
          legislatorId,
          role: "contact" as const,
        })),
      ]),
      votes: rows.flatMap(({ bill, yeaVotes, nayVotes }) => [
        ...yeaVotes.map((legislatorId) => ({
          billId: bill.id,
          legislatorId,
          vote: "yea" as const,
        })),
        ...nayVotes.map((legislatorId) => ({
          billId: bill.id,
          legislatorId,
          vote: "nay" as const,
        })),
      ]),
    };
    return tfpArchive.writeBills(archive, options);
  },
});

export const tfpNewsletters = defineDestination({
  name: TFP_DESTINATIONS.newsletters,
  title: "TFP newsletters",
  description: "TFP's newsletters, as Mailchimp archived them.",
  key: "url",
  fields: {
    url: {
      label: "Link",
      hint: "Its archived copy. A subscriber's id (e=…) is taken out of the link.",
      schema: link.transform(withoutSubscriberId),
    },
    sentOn: { label: "Date", hint: DATE_HINT, schema: date },
    headlines: {
      label: "Headlines",
      hint: "One per line.",
      schema: listOf(text, "line"),
    },
  },
  toRow: (values) => ({
    url: values.url,
    sentOn: values.sentOn,
    headlines: values.headlines.length > 0 ? values.headlines : null,
  }),
  write: (rows, { tfpArchive }, options) =>
    tfpArchive.writeNewsletters(rows, options),
});

/** The archive's destinations, in the order to import them. */
export const TFP_ARCHIVE_DESTINATIONS = [
  tfpLegislators,
  tfpBills,
  tfpNewsletters,
];
