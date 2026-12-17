/** The app's name, in the header and every browser title. */
export const APP_NAME = "DQC Data";

/** A page's browser title, e.g. "Dashboard - DQC Data". */
export function pageTitle(page: string) {
  return `${page} - ${APP_NAME}`;
}
