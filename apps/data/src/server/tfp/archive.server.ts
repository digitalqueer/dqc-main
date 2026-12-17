// Reads TFP's export, the JSON files of its Airtable base: bills.json,
// reps.json (the legislators) and newsletters.json. Every record is checked,
// and cleaned up on the way: text is trimmed, empty values are null, states
// become postal codes, and newsletter links lose their subscriber ids.
// Anything unexpected (an unknown value, a field the tables have no column
// for, a vote by a legislator the files don't have) stops the import before
// it writes anything, with a list of the problems.
import * as z from "zod";
import { stateCodeFromName } from "../../lib/states";
import {
  TFP_BILL_CATEGORIES,
  TFP_BILL_IMPACTS,
  TFP_BILL_PROGRESS,
  TFP_BILL_STATUSES,
  TFP_LEVELS,
  TFP_PARTIES,
  TFP_ROLES,
} from "../../lib/tfp";
import type {
  NewTfpBill,
  NewTfpLegislator,
  TfpNewsletter,
} from "../database/schema.server";

/** The export's files, parsed as JSON but not yet checked. */
export interface TfpArchiveFiles {
  bills: unknown;
  legislators: unknown;
  newsletters: unknown;
}

export interface TfpArchive {
  bills: NewTfpBill[];
  legislators: NewTfpLegislator[];
  links: {
    billId: string;
    legislatorId: string;
    role: "sponsor" | "contact";
  }[];
  votes: { billId: string; legislatorId: string; vote: "yea" | "nay" }[];
  newsletters: TfpNewsletter[];
}

/** The export doesn't match what the import expects; nothing was written. */
export class TfpArchiveError extends Error {
  constructor(readonly problems: string[]) {
    const shown = problems.slice(0, 20);
    const more = problems.length - shown.length;
    super(
      [
        `The TFP archive's files have ${problems.length} problem${problems.length === 1 ? "" : "s"}:`,
        ...shown.map((problem) => `  ${problem}`),
        ...(more > 0 ? [`  ...and ${more} more`] : []),
      ].join("\n"),
    );
    this.name = "TfpArchiveError";
  }
}

const airtableId = z
  .string()
  .regex(/^rec[A-Za-z0-9]{14}$/, "Not an Airtable id");
const requiredText = z.string().trim().min(1);
/** Missing, null and blank are all null. */
const optionalText = z
  .string()
  .nullish()
  .transform((value) => value?.trim() || null);
const isoDate = z.iso.date();
/** A link to a web page: http or https, nothing else. */
const webUrl = z.url({ protocol: /^https?$/ });
/**
 * An optional link to a web page. A few were typed without their scheme
 * (`docs.legis.wisconsin.gov/...`), and get https://.
 */
const optionalWebUrl = optionalText.transform((link, context) => {
  if (!link) return null;
  const result = webUrl.safeParse(
    /^[a-z][a-z0-9+.-]*:/i.test(link) ? link : `https://${link}`,
  );
  if (!result.success) {
    context.addIssue({ code: "custom", message: `Not a web link: "${link}"` });
    return z.NEVER;
  }
  return result.data;
});

const stateCode = z.string().transform((name, context) => {
  const code = stateCodeFromName(name);
  if (!code) {
    context.addIssue({ code: "custom", message: `Unknown state "${name}"` });
    return z.NEVER;
  }
  return code;
});

const billSchema = z
  .strictObject({
    id: airtableId,
    caseName: requiredText,
    level: z.enum(TFP_LEVELS),
    // A state's name, or "National" for a bill in Congress.
    state: z.string(),
    status: z.enum(TFP_BILL_STATUSES),
    impact: z.enum(TFP_BILL_IMPACTS),
    progress: z.enum(TFP_BILL_PROGRESS),
    categories: z.array(z.enum(TFP_BILL_CATEGORIES)),
    summary: optionalText,
    informationLink: webUrl,
    lastActivityDate: isoDate,
    sponsors: z.array(airtableId),
    representativesToContact: z.array(airtableId),
    yeaVotes: z.array(airtableId),
    nayVotes: z.array(airtableId),
  })
  .transform((bill, context) => {
    let state: NewTfpBill["state"] = null;
    if (bill.level === "National") {
      if (bill.state !== "National") {
        context.addIssue({
          code: "custom",
          message: `A national bill's state is "${bill.state}", not "National"`,
        });
      }
    } else {
      state = stateCodeFromName(bill.state) ?? null;
      if (!state) {
        context.addIssue({
          code: "custom",
          message: `Unknown state "${bill.state}"`,
        });
      }
    }
    return { ...bill, state };
  });

const legislatorSchema = z.strictObject({
  id: airtableId,
  name: requiredText,
  politicalParty: z.enum(TFP_PARTIES),
  role: z.enum(TFP_ROLES),
  level: z.enum(TFP_LEVELS),
  state: stateCode,
  district: requiredText,
  reelectionDate: isoDate.nullish(),
  legiscanId: z.number().int().positive().nullish(),
  // 0 means TFP had none.
  followTheMoneyId: z
    .number()
    .int()
    .nonnegative()
    .nullish()
    .transform((id) => id || null),
  email: optionalText,
  website: optionalWebUrl,
  facebook: optionalText,
  twitter: optionalText,
  capitolPhoneNumber: optionalText,
  capitolAddress: optionalText,
  districtPhoneNumber: optionalText,
  districtAddress: optionalText,
});

const newsletterSchema = z.strictObject({
  // MM/DD/YYYY
  date: z
    .string()
    .regex(/^\d{2}\/\d{2}\/\d{4}$/, "Not a MM/DD/YYYY date")
    .transform((date) => {
      const [month, day, year] = date.split("/");
      return `${year}-${month}-${day}`;
    })
    .pipe(isoDate),
  link: webUrl.transform(withoutSubscriberId),
  description: z.array(requiredText).nullable(),
});

/**
 * Mailchimp adds the subscriber's id (`e=`) to the links in its emails, and
 * some of the export's links came from one. It identifies who received that
 * copy, and the archived page doesn't need it.
 */
export function withoutSubscriberId(link: string) {
  const url = new URL(link);
  url.searchParams.delete("e");
  return url.toString();
}

/** Checks one file's records, adding a line to `problems` for each issue. */
function parseFile<Schema extends z.ZodType>(
  file: string,
  records: unknown,
  schema: Schema,
  problems: string[],
): z.output<Schema>[] {
  if (!Array.isArray(records)) {
    problems.push(`${file}: not a list of records`);
    return [];
  }
  const parsed: z.output<Schema>[] = [];
  records.forEach((record, index) => {
    const result = schema.safeParse(record);
    if (result.success) {
      parsed.push(result.data);
      return;
    }
    const id =
      record && typeof record === "object" && "id" in record
        ? ` (${String(record.id)})`
        : "";
    for (const issue of result.error.issues) {
      const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
      problems.push(`${file} #${index + 1}${id}: ${path}${issue.message}`);
    }
  });
  return parsed;
}

function findDuplicates(file: string, keys: string[], problems: string[]) {
  const seen = new Set<string>();
  for (const key of keys) {
    if (seen.has(key)) problems.push(`${file}: ${key} is listed twice`);
    seen.add(key);
  }
}

/** Checks the export and turns it into the archive's rows. */
export function parseTfpArchive(files: TfpArchiveFiles): TfpArchive {
  const problems: string[] = [];
  const bills = parseFile("bills.json", files.bills, billSchema, problems);
  const legislators = parseFile(
    "reps.json",
    files.legislators,
    legislatorSchema,
    problems,
  );
  const newsletters = parseFile(
    "newsletters.json",
    files.newsletters,
    newsletterSchema,
    problems,
  );

  findDuplicates(
    "bills.json",
    bills.map((bill) => bill.id),
    problems,
  );
  findDuplicates(
    "reps.json",
    legislators.map((row) => row.id),
    problems,
  );
  findDuplicates(
    "newsletters.json",
    newsletters.map((row) => row.link),
    problems,
  );

  const legislator_ids = new Set(
    legislators.map((legislator) => legislator.id),
  );
  const links: TfpArchive["links"] = [];
  const votes: TfpArchive["votes"] = [];
  for (const bill of bills) {
    const lists = [
      ["sponsors", bill.sponsors],
      ["representativesToContact", bill.representativesToContact],
      ["yeaVotes", bill.yeaVotes],
      ["nayVotes", bill.nayVotes],
    ] as const;
    for (const [field, ids] of lists) {
      for (const id of new Set(ids)) {
        if (!legislator_ids.has(id)) {
          problems.push(
            `bills.json (${bill.id}): ${field} lists ${id}, who isn't in reps.json`,
          );
        }
      }
    }
    for (const id of new Set(bill.sponsors)) {
      links.push({ billId: bill.id, legislatorId: id, role: "sponsor" });
    }
    for (const id of new Set(bill.representativesToContact)) {
      links.push({ billId: bill.id, legislatorId: id, role: "contact" });
    }
    const nays = new Set(bill.nayVotes);
    for (const id of new Set(bill.yeaVotes)) {
      if (nays.has(id)) {
        problems.push(`bills.json (${bill.id}): ${id} voted both yea and nay`);
      }
      votes.push({ billId: bill.id, legislatorId: id, vote: "yea" });
    }
    for (const id of nays) {
      votes.push({ billId: bill.id, legislatorId: id, vote: "nay" });
    }
  }

  if (problems.length > 0) throw new TfpArchiveError(problems);

  return {
    bills: bills.map((bill) => ({
      id: bill.id,
      caseName: bill.caseName,
      level: bill.level,
      state: bill.state,
      status: bill.status,
      impact: bill.impact,
      progress: bill.progress,
      categories: [...new Set(bill.categories)],
      summary: bill.summary,
      informationUrl: bill.informationLink,
      lastActivityOn: bill.lastActivityDate,
    })),
    legislators: legislators.map((legislator) => ({
      id: legislator.id,
      name: legislator.name,
      party: legislator.politicalParty,
      role: legislator.role,
      level: legislator.level,
      state: legislator.state,
      district: legislator.district,
      reelectionOn: legislator.reelectionDate ?? null,
      legiscanId: legislator.legiscanId ?? null,
      followTheMoneyId: legislator.followTheMoneyId,
      email: legislator.email,
      website: legislator.website,
      facebook: legislator.facebook,
      twitter: legislator.twitter,
      capitolPhone: legislator.capitolPhoneNumber,
      capitolAddress: legislator.capitolAddress,
      districtPhone: legislator.districtPhoneNumber,
      districtAddress: legislator.districtAddress,
    })),
    links,
    votes,
    newsletters: newsletters.map((newsletter) => ({
      url: newsletter.link,
      sentOn: newsletter.date,
      headlines: newsletter.description,
    })),
  };
}
