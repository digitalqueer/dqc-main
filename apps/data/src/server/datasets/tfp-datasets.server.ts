// Server-only: the Trans Formations Project's archive, as three datasets of
// the API: its bills, legislators and newsletters. TFP published all of it,
// so all three are public.
import { newsletterPath } from "../../lib/newsletters";
import { TFP_IMPORT_SOURCES } from "../../lib/tfp";
import { db } from "../database/index.server";
import { getServerEnv } from "../env.server";
import { ImportRunsRepository } from "../repositories/import-runs.repository.server";
import { NewsletterArchiveRepository } from "../repositories/newsletter-archive.repository.server";
import { TfpArchiveRepository } from "../repositories/tfp-archive.repository.server";
import type { DatasetDefinition } from "./datasets.server";

const SOURCE = "Trans Formations Project";

const archive = new TfpArchiveRepository(db);
const import_runs = new ImportRunsRepository(db);
const newsletter_archive = new NewsletterArchiveRepository(db);

/** When an import last changed the archive. */
const archiveUpdatedAt = () => import_runs.lastSucceededAt(TFP_IMPORT_SOURCES);

const bills: DatasetDefinition = {
  id: "tfp-bills",
  name: "Anti-trans bills (TFP)",
  description:
    "Anti-trans bills in state legislatures and Congress that the Trans Formations Project tracked, with how far each got. Newest activity first.",
  source: SOURCE,
  isPublic: true,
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
  count: () => archive.countBills(),
  rows: (page) => archive.listBills(page),
};

const legislators: DatasetDefinition = {
  id: "tfp-legislators",
  name: "Legislators (TFP)",
  description:
    "State legislators and members of Congress the Trans Formations Project listed as sponsoring, voting on or to contact about a bill. By state, then name.",
  source: SOURCE,
  isPublic: true,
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
  count: () => archive.countLegislators(),
  rows: (page) => archive.listLegislators(page),
};

const newsletters: DatasetDefinition = {
  id: "tfp-newsletters",
  name: "Newsletters (TFP)",
  description:
    "The Trans Formations Project's newsletters, with their headlines and a link to each one's archived copy. Newest first.",
  source: SOURCE,
  isPublic: true,
  columns: [
    { key: "sentOn", label: "Sent", type: "date", description: null },
    { key: "headlines", label: "Headlines", type: "list", description: null },
    {
      key: "url",
      label: "Newsletter",
      type: "url",
      description: "The newsletter on Mailchimp",
    },
    {
      key: "archivedCopy",
      label: "Archived copy",
      type: "url",
      description: "The newsletter as it was sent, kept by DQC",
    },
  ],
  // An upload or an edit in the archive changes its copies' links.
  updatedAt: async () => {
    const [imported, archived] = await Promise.all([
      archiveUpdatedAt(),
      newsletter_archive.lastChangedAt(),
    ]);
    if (!imported || !archived) return imported ?? archived;
    return new Date(Math.max(imported.getTime(), archived.getTime()));
  },
  count: () => archive.countNewsletters(),
  rows: async (page) => {
    const { origin } = getServerEnv();
    const rows = await archive.listNewsletters(page);
    return rows.map(({ copySlug, ...newsletter }) => ({
      ...newsletter,
      archivedCopy: copySlug ? `${origin}${newsletterPath(copySlug)}` : null,
    }));
  },
};

export const TFP_DATASETS = [bills, legislators, newsletters];
