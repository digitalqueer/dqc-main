// Client-safe module: what's different between the sites this code runs
// (DQC and DQC3): names, copy, the not-found page's logo, and analytics. The
// look, the features and the admin are the same. Each deployment picks one with
// the SITE variable (see getSite in lib/site.ts); its content lives in its own
// database. Keep imports relative: drizzle.config.ts and the production
// migrator import this module.

export const SITE_IDS = ["dqc", "dqc3"] as const;
export type SiteId = (typeof SITE_IDS)[number];

/** The site when SITE isn't set, so DQC's deployment needs no new settings. */
export const DEFAULT_SITE_ID: SiteId = "dqc";

export interface Site {
  id: SiteId;
  /** Browser titles (after " - "), og:site_name, share cards, the feed. */
  name: string;
  /** In running text, e.g. "DQC's newsletters" and "Re: Your message to DQC". */
  short_name: string;
  /** The home page's browser title, and every page's until it sets its own. */
  title: string;
  /** Every page's description until it sets its own. */
  description: string;
  /** The RSS feed's description. */
  feed_description: string;
  /** The header picks one of these at random for the site's name. */
  header_names: readonly string[];
  /** The footer's line. */
  copyright: string;
  /** The not-found page's logo, drawn in characters. */
  logo_ascii_art: string;
  /**
   * Plausible: the site's domain there and the server's origin. Null for no
   * analytics (no script, and no link to it from the dashboard).
   */
  analytics: { domain: string; origin: string } | null;
}

const DQC_LOGO = `
0000000000000         0000000000000        000000000000
0000000000000000    00000000000000000   000000000000000000
0000       0000000000000        0000000000000        000000
0000          00000000             00000000            00000
0000           000000               000000              0
0000           00000                00000
0000            0000                00000
0000           00000                00000
0000           000000               000000              000
0000          000000000           000000000            00000
0000        0000000000000       0000   000000        000000
0000000000000000    00000000000000000000000000000000000000
0000000000000          00000000000000000   000000000000
`;

const DQC3_LOGO = `
00000000000000                 000000000000               000000000000
0000000000000000000         0000000000000000000        000000000000000000         000000000000000000
000000000000000000000    000000000      000000000    00000000      000000000      000000000000000000
00000           0000000 000000              000000 000000              000000                 00000
00000             0000000000                  000000000                  00000              00000
00000               0000000                    0000000                    0               00000
00000               000000                      000000                                 000000
00000                00000                      00000                                0000000000
00000                00000                      00000                                 000000000000
00000                00000                      00000                                         00000
00000               0000000                     000000                                         00000
00000               0000000                    0000000                    0000                  0000
00000              0000000000                0000 00000                  00000                 00000
00000           0000000 0000000            0000    000000              000000    00000         00000
000000000000000000000     00000000000000000000000000 00000000      000000000      000000     000000
0000000000000000000          00000000000000000000000   000000000000000000          00000000000000
00000000000000                    000000000000000000      000000000000                00000000
`;

export const SITES: Readonly<Record<SiteId, Site>> = {
  dqc: {
    id: "dqc",
    name: "Digital Queer Collective",
    short_name: "DQC",
    title: "Digital Queer Collective - Social Enterprise",
    description:
      "The Digital Queer Collective [DQC] is a community of 2SLGBTQIA+ technologists and policy strategists dedicated to creating innovative software that celebrates inclusivity, creativity, and user diversity.",
    feed_description: "Thoughts from the Digital Queer Collective",
    header_names: [
      "DigitalQueerCollective",
      "digitalQueerCollective",
      "digital_queer_collective",
      "DigitalQueer",
      "digitalQueer",
      "digital_queer",
      "DQC",
      "dqc",
    ],
    copyright: "© 2026. DigitalQueer LLC. All Rights Reserved.",
    logo_ascii_art: DQC_LOGO,
    analytics: { domain: "dqc.dev", origin: "https://analytics.dqc.dev" },
  },
  // Placeholder copy until DQC3 settles its own: everything but the name, the
  // header names and the logo (from dqc3.org) is a stand-in to replace.
  dqc3: {
    id: "dqc3",
    name: "DQC3",
    short_name: "DQC3",
    title: "DQC3",
    description:
      "DQC3 is the Digital Queer Collective's sister organization, working in the nonprofit space.",
    feed_description: "Thoughts from DQC3",
    header_names: ["DQC3", "dqc3"],
    copyright: "© 2026. DQC3. All Rights Reserved.",
    logo_ascii_art: DQC3_LOGO,
    // Not set up yet: add dqc3.org on the Plausible server first.
    analytics: null,
  },
};

/** Whether `value` names a site. */
export const isSiteId = (value: string): value is SiteId =>
  (SITE_IDS as readonly string[]).includes(value);

/**
 * The site SITE names, DQC's when it's blank. Throws for any other value, so
 * a typo fails loudly instead of showing another site's name.
 */
export function siteIdFrom(value: string | undefined): SiteId {
  const id = value?.trim() || DEFAULT_SITE_ID;
  if (!isSiteId(id)) {
    throw new Error(
      `SITE is "${value}"; it must be one of: ${SITE_IDS.join(", ")}.`,
    );
  }
  return id;
}

/**
 * DATABASE_URL with the site as the Postgres setting `app.site`, which the
 * content migrations read: DQC's content only goes into DQC's database.
 */
export function withSiteSetting(database_url: string, site: SiteId) {
  const url = new URL(database_url);
  const options = url.searchParams.get("options");
  url.searchParams.set(
    "options",
    [options, `-c app.site=${site}`].filter(Boolean).join(" "),
  );
  return url.toString();
}
