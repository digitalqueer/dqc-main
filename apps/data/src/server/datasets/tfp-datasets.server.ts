// Server-only: the Trans Formations Project's archive, as three datasets of
// the API: its bills, legislators and newsletters.
import { and, asc, count, desc, eq, max } from "drizzle-orm";
import { db } from "../database/index.server";
import {
  importRun,
  tfpBill,
  tfpLegislator,
  tfpNewsletter,
} from "../database/schema.server";
import { TFP_ARCHIVE_SOURCE } from "../tfp/import.server";
import type { DatasetDefinition } from "./datasets.server";

const SOURCE = "Trans Formations Project";

/** When the archive last imported successfully. */
async function archiveUpdatedAt() {
  const [row] = await db
    .select({ at: max(importRun.finishedAt) })
    .from(importRun)
    .where(
      and(
        eq(importRun.source, TFP_ARCHIVE_SOURCE),
        eq(importRun.status, "succeeded"),
      ),
    );
  return row?.at ?? null;
}

const bills: DatasetDefinition = {
  id: "tfp-bills",
  name: "Anti-trans bills (TFP)",
  description:
    "Anti-trans bills in state legislatures and Congress that the Trans Formations Project tracked, with how far each got. Newest activity first.",
  source: SOURCE,
  columns: [
    { key: "caseName", label: "Bill", type: "text", description: null },
    {
      key: "state",
      label: "State",
      type: "text",
      description: "Postal code; empty for a bill in Congress",
    },
    {
      key: "level",
      label: "Level",
      type: "text",
      description: "State or National",
    },
    { key: "status", label: "Status", type: "text", description: null },
    {
      key: "progress",
      label: "Progress",
      type: "text",
      description: "How far it got, e.g. Senate Committee or To Governor",
    },
    {
      key: "categories",
      label: "Categories",
      type: "list",
      description: "What it targets, e.g. Healthcare",
    },
    {
      key: "lastActivityOn",
      label: "Last activity",
      type: "date",
      description: null,
    },
    { key: "summary", label: "Summary", type: "text", description: null },
    {
      key: "informationUrl",
      label: "More information",
      type: "url",
      description: "The bill's page, usually on LegiScan",
    },
  ],
  updatedAt: archiveUpdatedAt,
  count: async () =>
    (await db.select({ count: count() }).from(tfpBill))[0]?.count ?? 0,
  rows: ({ limit, offset }) =>
    db
      .select({
        caseName: tfpBill.caseName,
        state: tfpBill.state,
        level: tfpBill.level,
        status: tfpBill.status,
        progress: tfpBill.progress,
        categories: tfpBill.categories,
        lastActivityOn: tfpBill.lastActivityOn,
        summary: tfpBill.summary,
        informationUrl: tfpBill.informationUrl,
      })
      .from(tfpBill)
      .orderBy(
        desc(tfpBill.lastActivityOn),
        asc(tfpBill.caseName),
        asc(tfpBill.id),
      )
      .limit(limit)
      .offset(offset),
};

const legislators: DatasetDefinition = {
  id: "tfp-legislators",
  name: "Legislators (TFP)",
  description:
    "State legislators and members of Congress the Trans Formations Project listed as sponsoring, voting on or to contact about a bill. By state, then name.",
  source: SOURCE,
  columns: [
    { key: "name", label: "Name", type: "text", description: null },
    { key: "party", label: "Party", type: "text", description: null },
    {
      key: "role",
      label: "Role",
      type: "text",
      description: "e.g. Senator",
    },
    {
      key: "level",
      label: "Level",
      type: "text",
      description: "State or National",
    },
    {
      key: "state",
      label: "State",
      type: "text",
      description: "Postal code of the state they represent",
    },
    { key: "district", label: "District", type: "text", description: null },
    {
      key: "reelectionOn",
      label: "Up for reelection",
      type: "date",
      description: null,
    },
    { key: "website", label: "Website", type: "url", description: null },
    { key: "email", label: "Email", type: "text", description: null },
  ],
  updatedAt: archiveUpdatedAt,
  count: async () =>
    (await db.select({ count: count() }).from(tfpLegislator))[0]?.count ?? 0,
  rows: ({ limit, offset }) =>
    db
      .select({
        name: tfpLegislator.name,
        party: tfpLegislator.party,
        role: tfpLegislator.role,
        level: tfpLegislator.level,
        state: tfpLegislator.state,
        district: tfpLegislator.district,
        reelectionOn: tfpLegislator.reelectionOn,
        website: tfpLegislator.website,
        email: tfpLegislator.email,
      })
      .from(tfpLegislator)
      .orderBy(
        asc(tfpLegislator.state),
        asc(tfpLegislator.name),
        asc(tfpLegislator.id),
      )
      .limit(limit)
      .offset(offset),
};

const newsletters: DatasetDefinition = {
  id: "tfp-newsletters",
  name: "Newsletters (TFP)",
  description:
    "The Trans Formations Project's newsletters, with their headlines. Newest first.",
  source: SOURCE,
  columns: [
    { key: "sentOn", label: "Sent", type: "date", description: null },
    { key: "headlines", label: "Headlines", type: "list", description: null },
    {
      key: "url",
      label: "Newsletter",
      type: "url",
      description: "The newsletter on Mailchimp",
    },
  ],
  updatedAt: archiveUpdatedAt,
  count: async () =>
    (await db.select({ count: count() }).from(tfpNewsletter))[0]?.count ?? 0,
  rows: ({ limit, offset }) =>
    db
      .select({
        sentOn: tfpNewsletter.sentOn,
        headlines: tfpNewsletter.headlines,
        url: tfpNewsletter.url,
      })
      .from(tfpNewsletter)
      .orderBy(desc(tfpNewsletter.sentOn), asc(tfpNewsletter.url))
      .limit(limit)
      .offset(offset),
};

export const TFP_DATASETS = [bills, legislators, newsletters];
