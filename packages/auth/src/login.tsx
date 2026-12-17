import Button from "@dqc/ui/Button";
import { LogInIcon } from "lucide-react";
import * as z from "zod";
import { auth_client } from "./auth-client";

/**
 * The /login route's search. ?redirect= is set by requireSession. Only a path
 * on this site is followed (not "//host" or "/\host", which browsers treat as
 * another site); anything else is dropped.
 */
export const loginSearchSchema = z.object({
  redirect: z
    .string()
    .regex(/^\/(?![/\\])/)
    .optional()
    .catch(undefined),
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
