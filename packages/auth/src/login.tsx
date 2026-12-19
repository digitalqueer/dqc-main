import Button, { buttonVariants } from "@dqc/ui/Button";
import { CONTROL_CLASSES, LABEL_CLASSES } from "@dqc/ui/InputField";
import { Turnstile, type TurnstileHandle } from "@dqc/ui/Turnstile";
import { LogInIcon, LogOutIcon, MailIcon } from "lucide-react";
import { type FormEvent, useId, useRef, useState } from "react";
import * as z from "zod";
import type { SignInOptions } from "./auth.functions";
import { auth_client } from "./auth-client";
import { MAGIC_LINK_MINUTES } from "./shared";

/**
 * The /login route's search. ?redirect= is set by requireAdmin. Only a path
 * on this site is followed (not "//host" or "/\host", which browsers treat as
 * another site); anything else is dropped. ?error= is set by Better Auth when
 * signing in fails.
 */
export const loginSearchSchema = z.object({
  redirect: z
    .string()
    .regex(/^\/(?![/\\])/)
    .optional()
    .catch(undefined),
  error: z.string().max(100).optional().catch(undefined),
});

/**
 * Signs in through DQC's sign-in service, then goes to `redirect`: a path on
 * this site, from loginSearchSchema.
 */
export function SignInButton({
  redirect = "/dashboard",
}: {
  redirect?: string;
}) {
  return (
    <Button
      onClick={() =>
        auth_client.signIn.social({
          provider: "dqc",
          callbackURL: redirect,
        })
      }
    >
      <LogInIcon strokeWidth={1.5} size={16} />
      <span>Sign In with DQC</span>
    </Button>
  );
}

/** What went wrong, from ?error=. Only a code is shown, never other text. */
function errorMessage(code: string) {
  switch (code.toUpperCase()) {
    case "INVALID_TOKEN":
    case "EXPIRED_TOKEN":
      return "That sign-in link has expired or was already used. Ask for a new one.";
    case "BANNED_USER":
      return "This account can't sign in.";
    default:
      return /^[\w-]+$/.test(code)
        ? `Signing in didn't work (${code}). Try again.`
        : "Signing in didn't work. Try again.";
  }
}

/** Why the email form's request failed, from Better Auth's error. */
function sendProblem(error: { status: number; code?: string }) {
  if (error.status === 429) {
    return "Too many sign-in emails were asked for from here. Wait a minute, then try again.";
  }
  if (
    error.code === "VERIFICATION_FAILED" ||
    error.code === "MISSING_RESPONSE"
  ) {
    return "The check that you're human didn't pass. Try again.";
  }
  if (error.status === 400) return "That doesn't look like an email address.";
  return "Couldn't send the email. Try again in a moment.";
}

/**
 * Signs out, then shows the sign-in page again. A DQC session also ends at
 * DQC's sign-in service, which sends them back; a magic link's has nothing
 * more to end.
 */
async function signOut() {
  const { data } = await auth_client.signOut({ callbackURL: "/login" });
  if (!data?.redirect) window.location.reload();
}

/** Asks for a magic link, behind Turnstile when it's set up. */
function MagicLinkForm({
  redirect,
  turnstile_site_key,
  on_sent,
}: {
  redirect?: string;
  turnstile_site_key: string | null;
  on_sent: () => void;
}) {
  const email_id = useId();
  const turnstile_ref = useRef<TurnstileHandle>(null);
  const [email, set_email] = useState("");
  const [token, set_token] = useState<string | null>(null);
  const [is_sending, set_is_sending] = useState(false);
  const [sent_to, set_sent_to] = useState<string | null>(null);
  const [problem, set_problem] = useState<string | null>(null);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (turnstile_site_key && !token) {
      set_problem(
        "Wait for the check that you're human to finish, then try again.",
      );
      return;
    }
    const address = email.trim();
    // Back here, with the error, if the link turns out to be no good.
    const error_url = redirect
      ? `/login?${new URLSearchParams({ redirect })}`
      : "/login";
    set_is_sending(true);
    set_problem(null);
    try {
      const { error } = await auth_client.signIn.magicLink(
        {
          email: address,
          callbackURL: redirect ?? "/",
          errorCallbackURL: error_url,
        },
        token ? { headers: { "x-captcha-response": token } } : undefined,
      );
      if (error) set_problem(sendProblem(error));
      else {
        set_sent_to(address);
        on_sent();
      }
    } catch {
      set_problem(
        "Couldn't reach the server. Check your connection and try again.",
      );
    } finally {
      set_is_sending(false);
      // A token passes once, so the next send needs a new one.
      turnstile_ref.current?.reset();
    }
  };

  if (sent_to) {
    return (
      <div role="status" className="flex flex-col gap-2 border p-3">
        <p className="font-medium">Check your email</p>
        <p className="text-sm text-neutral-300">
          A sign-in link is on its way to {sent_to}. It works once, for the next{" "}
          {MAGIC_LINK_MINUTES} minutes.
        </p>
        <Button
          variant="ghost"
          className="-ml-3"
          onClick={() => {
            set_sent_to(null);
            set_email("");
          }}
        >
          Use another email
        </Button>
      </div>
    );
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => void send(e)}>
      <div>
        <label htmlFor={email_id} className={LABEL_CLASSES}>
          Email
        </label>
        <input
          id={email_id}
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => set_email(e.target.value)}
          className={CONTROL_CLASSES}
        />
      </div>
      {turnstile_site_key && (
        <Turnstile
          ref={turnstile_ref}
          site_key={turnstile_site_key}
          action="sign-in"
          on_token={set_token}
        />
      )}
      {problem && (
        <p role="alert" className="text-sm text-rose-300">
          {problem}
        </p>
      )}
      <Button type="submit" loading={is_sending} disabled={is_sending}>
        <MailIcon strokeWidth={1.5} size={16} aria-hidden />
        <span>Email Me a Sign-In Link</span>
      </Button>
    </form>
  );
}

/** Where the signed-in panel sends someone who isn't an admin. */
export interface HomeLink {
  href: string;
  label: string;
}

const HOME_PAGE: HomeLink = { href: "/", label: "Go to the Home Page" };

/** For someone already signed in: who they are, and a way out. */
function SignedIn({
  user,
  redirect,
  home,
}: {
  user: NonNullable<SignInOptions["user"]>;
  redirect?: string;
  home: HomeLink | null;
}) {
  return (
    <section className="flex max-w-md flex-col gap-4">
      <h2 className="text-2xl font-semibold">Signed In</h2>
      <p>
        You're signed in as <strong>{user.email}</strong>.
      </p>
      {!user.is_admin && (
        <p className="text-neutral-300">
          The dashboard is only for DQC's admins, who sign in with DQC.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {user.is_admin ? (
          <a href={redirect ?? "/dashboard"} className={buttonVariants()}>
            Go to the Dashboard
          </a>
        ) : (
          home && (
            <a href={home.href} className={buttonVariants()}>
              {home.label}
            </a>
          )
        )}
        <Button variant="ghost" onClick={() => void signOut()}>
          <LogOutIcon strokeWidth={1.5} size={16} aria-hidden />
          <span>Sign Out</span>
        </Button>
      </div>
    </section>
  );
}

/**
 * The sign-in page: Sign In with DQC, for DQC's team, and an email form that
 * sends a magic link, for everyone else. `options` comes from
 * getSignInOptions, and `redirect` and `error` from loginSearchSchema.
 * `home` is where someone signed in who isn't an admin can go: the home page
 * unless the app says otherwise, or nowhere (null) when it has nothing for
 * them.
 */
export function SignInPanel({
  options,
  redirect,
  error,
  home = HOME_PAGE,
}: {
  options: SignInOptions;
  redirect?: string;
  error?: string;
  home?: HomeLink | null;
}) {
  // An error from an old link stops mattering once a new one is sent.
  const [show_error, set_show_error] = useState(true);

  if (options.user) {
    return <SignedIn user={options.user} redirect={redirect} home={home} />;
  }

  return (
    <section className="flex max-w-md flex-col gap-6">
      <h2 className="text-2xl font-semibold">Sign In</h2>
      {error && show_error && (
        <p role="alert" className="border border-rose-300 p-3 text-sm">
          {errorMessage(error)}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <SignInButton redirect={redirect} />
        <p className="text-sm text-neutral-300">
          For DQC's team, with your DQC account.
        </p>
      </div>
      {options.can_email && (
        <>
          <div className="flex items-center gap-3 text-sm text-neutral-400">
            <span className="h-px grow bg-neutral-700" />
            <span>or</span>
            <span className="h-px grow bg-neutral-700" />
          </div>
          <div className="flex flex-col gap-3">
            <p className="text-sm text-neutral-300">
              Sign in with a link sent to your email. If you don't have an
              account yet, the link makes one.
            </p>
            <MagicLinkForm
              redirect={redirect}
              turnstile_site_key={options.turnstile_site_key}
              on_sent={() => set_show_error(false)}
            />
          </div>
        </>
      )}
    </section>
  );
}
