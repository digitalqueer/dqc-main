// Server-only: sends an email with Resend, from EMAIL_FROM with the
// RESEND_SECRET_KEY key. In development, MAILPIT_URL sends it to Mailpit
// instead (compose.yaml's mailpit service), so nothing leaves the machine.
// Each is read when an email is sent, never at module scope.
import type { ReactElement } from "react";
import { render, toPlainText } from "react-email";
import { Resend } from "resend";

/** Who development emails are from when EMAIL_FROM isn't set. */
const DEV_FROM = "DQC <no-reply@localhost>";

/** The settings sending still needs, by name; empty when it's set up. */
export function missingEmailConfig() {
  const missing: string[] = [];
  if (!process.env.RESEND_SECRET_KEY) missing.push("RESEND_SECRET_KEY");
  if (!process.env.EMAIL_FROM) missing.push("EMAIL_FROM");
  return missing;
}

/**
 * Whether emails go anywhere: they're sent once Resend or Mailpit is set up,
 * and in development they're printed to the server's log otherwise.
 */
export function canSendEmail() {
  return (
    Boolean(process.env.MAILPIT_URL) ||
    missingEmailConfig().length === 0 ||
    process.env.NODE_ENV !== "production"
  );
}

/** "Name <address>" or a bare address, as Mailpit's API wants it. */
function mailpitAddress(value: string) {
  const match = /^\s*(.*?)\s*<([^<>]+)>\s*$/.exec(value);
  return match
    ? { Name: match[1].replace(/^"|"$/g, ""), Email: match[2] }
    : { Name: "", Email: value.trim() };
}

/** Hands the email to Mailpit's send API, which keeps it for its web UI. */
async function sendToMailpit(
  base_url: string,
  email: { to: string; subject: string; html: string; text: string },
) {
  let response: Response;
  try {
    response = await fetch(new URL("/api/v1/send", base_url), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        From: mailpitAddress(process.env.EMAIL_FROM || DEV_FROM),
        To: [mailpitAddress(email.to)],
        Subject: email.subject,
        HTML: email.html,
        Text: email.text,
      }),
    });
  } catch (error) {
    throw new Error(`Couldn't reach Mailpit at ${base_url}`, { cause: error });
  }
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 200);
    throw new Error(
      `Mailpit didn't take the email (${response.status}): ${detail}`,
    );
  }
}

/**
 * Renders `react` (with a plain-text copy, for clients that want it) and
 * sends it to one address. Throws if Resend (or Mailpit) refuses it or can't
 * be reached.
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

  // Development under compose: Mailpit takes it, even if Resend is set up.
  const mailpit_url = process.env.MAILPIT_URL;
  if (mailpit_url) {
    await sendToMailpit(mailpit_url, { to, subject, html, text });
    return;
  }

  const missing = missingEmailConfig();
  if (missing.length > 0) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(`Email isn't set up: set ${missing.join(" and ")}.`);
    }
    // Development without Resend or Mailpit: the email (and any link in it)
    // goes to the server's log, so signing in still works.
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
