# @dqc/email

The emails DQC's apps send, written as [React Email](https://react.email) components and sent with [Resend](https://resend.com). For now that's the two sign-in emails [`@dqc/auth`](../auth/README.md) sends:

- **`SignInLink`**: a magic link, which works once, for 10 minutes.
- **`SignInWithDqc`**: sent in place of a link when the address belongs to someone who signs in with DQC (an admin). It points them to the sign-in page.

## Sending one

```ts
import { sendEmail } from "@dqc/email/send";
import { signInLinkEmail } from "@dqc/email/sign-in";

await sendEmail({ to, ...signInLinkEmail({ url, host, minutes: 10 }) });
```

`sendEmail` renders the email to HTML, with a plain-text copy, and sends it to one address. It throws if Resend refuses it or can't be reached. Each email has a function like `signInLinkEmail` that gives its subject and its React element, so the subject stays next to the email.

It needs, in the app's environment:

| Variable            | Value                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------- |
| `RESEND_SECRET_KEY` | A Resend API key that can send                                                                          |
| `EMAIL_FROM`        | Who it's from, e.g. `DQC <no-reply@dqc.dev>`, on a domain verified in Resend. Quote it in `.env` files. |
| `MAILPIT_URL`       | Development only: send to [Mailpit](https://mailpit.axllent.org) at this URL instead (see below)        |

**In development under `docker compose`**, `MAILPIT_URL` is set, so `sendEmail` hands every email to the stack's Mailpit over its HTTP API, even with a Resend key set. Read them at <http://localhost:8025>, links and all. `EMAIL_FROM` is optional there. **In development without Mailpit or Resend**, `sendEmail` prints each email to the server's log instead, so signing in with a link still works. **In production** it throws, and `canSendEmail()` is false, so the sign-in page hides its email form rather than offer one that fails. `missingEmailConfig()` names what's missing.

The site's contact form also uses Resend, to add people to its contacts, with the same `RESEND_SECRET_KEY`. That's the site's own code, not this package.

## Writing an email

Emails live in [`src/emails/`](src/emails), one component each, inside `EmailLayout` (from [`Layout.tsx`](src/emails/Layout.tsx)), which sets the width, font and footer. Style them with inline `style` objects, as the layout's shared styles do: email clients ignore stylesheets and Tailwind's classes. Give each one `PreviewProps`, example props to see it with, and add it to `EMAILS` in [`preview.tsx`](src/preview.tsx).

To see them while writing, run this from the root:

```sh
pnpm --filter @dqc/email preview
```

It renders each email with its `PreviewProps`, as HTML and plain text, into a folder in the system's temporary directory, and prints each file's address: open the HTML in a browser. It renders them again each time a file changes; reload the page to see it.

React Email's own preview server isn't used: it brings Next.js, which better-auth would then take as an optional peer, so every app's image would install it.

## What it exports

| Import               | What it is                                                                     |
| -------------------- | ------------------------------------------------------------------------------ |
| `@dqc/email/send`    | `sendEmail`, `canSendEmail` and `missingEmailConfig`; server-only              |
| `@dqc/email/sign-in` | `signInLinkEmail` and `signInWithDqcEmail`: each email's subject and component |

Like the other packages, it isn't built: `exports` points at the source, and each app's Vite build compiles it.
