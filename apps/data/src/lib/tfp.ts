// The Trans Formations Project's archive: the anti-trans legislation TFP
// tracked from 2022 until it shut down in September 2025, the legislators
// behind it, and TFP's newsletters. The values below are the ones the
// archive's records use, spelled as TFP's Airtable base had them. The import
// rejects any other, so a new one is added here on purpose.

/**
 * The import destinations that fill the archive, by their names in
 * import_run (see server/imports/tfp-destinations.server.ts).
 */
export const TFP_DESTINATIONS = {
  legislators: "tfp-legislators",
  bills: "tfp-bills",
  newsletters: "tfp-newsletters",
} as const;

/**
 * Every import_run source that changed the archive: its destinations, and
 * "tfp-archive", the import of TFP's JSON files that came before them.
 */
export const TFP_IMPORT_SOURCES = [
  "tfp-archive",
  ...Object.values(TFP_DESTINATIONS),
];

/** Where a bill or a legislator sits: a state's legislature, or Congress. */
export const TFP_LEVELS = ["State", "National"] as const;
export type TfpLevel = (typeof TFP_LEVELS)[number];

export const TFP_BILL_STATUSES = [
  "Active",
  "Passed",
  "Failed",
  "Not Anti-Trans in current form",
] as const;

/** Whether a bill would harm trans people (most) or help them. */
export const TFP_BILL_IMPACTS = ["Negative", "Positive"] as const;

/** How far a bill got. */
export const TFP_BILL_PROGRESS = [
  "Introduced",
  "House Committee",
  "Senate Committee",
  "Joint Committee",
  "House Floor",
  "Senate Floor",
  "Crossed over",
  "Final vote",
  "Conference Between Chambers",
  "To Governor",
  "Veto Override Vote",
  "Passed",
  "Failed",
  "Injuncted",
  "Struck Down",
  "Undone",
] as const;

export const TFP_BILL_CATEGORIES = [
  "Bathrooms",
  "Book Ban",
  "Censorship",
  "Digital Censorship",
  "Documents",
  "Drag",
  "Educational Censorship",
  "Health Care",
  "Parents Rights",
  "Schools",
  "Sports",
  "Student Suppression",
  "Trans Erasure",
  "Other",
] as const;

export const TFP_PARTIES = [
  "Republican",
  "Democrat",
  "Independent",
  "Libertarian",
  "Progressive",
  "Nonpartisan",
  "Unaffiliated",
  "Unenrolled",
  // A seat without a legislator.
  "Vacant",
] as const;

export const TFP_ROLES = [
  "House Representative",
  "Assembly Member",
  "Senator",
] as const;

/** How a legislator is tied to a bill, besides voting on it. */
export const TFP_BILL_LEGISLATOR_ROLES = ["sponsor", "contact"] as const;

export const TFP_VOTES = ["yea", "nay"] as const;
