import { auth_client } from "@dqc/auth/client";
import Button from "@dqc/ui/Button";
import { Link as TanstackLink } from "@tanstack/react-router";
import { LogInIcon, LogOutIcon } from "lucide-react";

export default function Footer() {
  const session = auth_client.useSession();

  return (
    <footer className="container mx-auto mb-4 flex w-full max-w-4xl items-center gap-2 p-2 px-6">
      <p className="grow text-sm text-neutral-300">
        The Digital Queer Collective's data platform
      </p>
      {session.data ? (
        // Signs out, then shows the sign-in page.
        <Button onClick={() => auth_client.signOut({ callbackURL: "/login" })}>
          <LogOutIcon strokeWidth={1.5} size={16} />
          <span className="sr-only">Sign Out</span>
        </Button>
      ) : (
        <TanstackLink to="/login" title="Sign in">
          <LogInIcon strokeWidth={1.5} size={16} aria-hidden />
          <span className="sr-only">Sign in</span>
        </TanstackLink>
      )}
    </footer>
  );
}
