// Renders each email with its PreviewProps, as HTML and plain text, into a
// folder outside the repository, and prints where: open the HTML in a
// browser. `pnpm --filter @dqc/email preview` runs it, and runs it again on
// each save. A new email goes in EMAILS.
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { render, toPlainText } from "react-email";
import { SignInLink } from "./emails/SignInLink";
import { SignInWithDqc } from "./emails/SignInWithDqc";

const EMAILS = {
  SignInLink: <SignInLink {...SignInLink.PreviewProps} />,
  SignInWithDqc: <SignInWithDqc {...SignInWithDqc.PreviewProps} />,
};

const out = join(tmpdir(), "dqc-email-preview");
await mkdir(out, { recursive: true });
for (const [name, email] of Object.entries(EMAILS)) {
  const html = await render(email);
  const file = join(out, `${name}.html`);
  await writeFile(file, html);
  await writeFile(join(out, `${name}.txt`), toPlainText(html));
  console.info(`${name}: ${pathToFileURL(file)}`);
}
