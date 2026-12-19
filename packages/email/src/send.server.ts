// Server-only: sends an email with Resend, from EMAIL_FROM with the
// RESEND_SECRET_KEY key. Each is read when an email is sent, never at module
// scope.
import type { ReactElement } from "react";
import { render, toPlainText } from "react-email";
import { Resend } from "resend";

/** The settings sending still needs, by name; empty when it's set up. */
export function missingEmailConfig() {
  const missing: string[] = [];
  if (!process.env.RESEND_SECRET_KEY) missing.push("RESEND_SECRET_KEY");
  if (!process.env.EMAIL_FROM) missing.push("EMAIL_FROM");
  return missing;
}

/**
 * Whether emails go anywhere: they're sent once Resend is set up, and in
 * development they're printed to the server's log instead.
 */
export function canSendEmail() {
  return (
    missingEmailConfig().length === 0 || process.env.NODE_ENV !== "production"
  );
}

/**
 * Renders `react` (with a plain-text copy, for clients that want it) and
 * sends it to one address. Throws if Resend refuses it or can't be reached.
 */
export async function sendEmail({
  to,
  subject,
  react,
}: {
  to: string;
  subject: string;
  react: ReactElement;
}) {
  const html = await render(react);
  const text = toPlainText(html);
  const missing = missingEmailConfig();

  if (missing.length > 0) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(`Email isn't set up: set ${missing.join(" and ")}.`);
    }
    // Development without Resend: the email (and any link in it) goes to the
    // server's log, so signing in still works.
    console.info(`[email] To ${to}: ${subject}\n\n${text}\n`);
    return;
  }

  const { error } = await new Resend(process.env.RESEND_SECRET_KEY).emails.send(
    {
      from: process.env.EMAIL_FROM ?? "",
      to,
      subject,
      html,
      text,
    },
  );
  if (error) throw new Error(`Resend didn't send the email: ${error.message}`);
}
