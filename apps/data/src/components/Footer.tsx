import { auth_client, signOut } from "@dqc/auth/client";
import Button from "@dqc/ui/Button";
import { Link as TanstackLink, useLocation } from "@tanstack/react-router";
import { LogInIcon, LogOutIcon } from "lucide-react";

export default function Footer() {
  const session = auth_client.useSession();
  // Signing in comes back to this page (e.g. a dataset's, to download it).
  const here = useLocation({ select: (location) => location.href });
  const is_login = here.startsWith("/login");

  return (
    <footer className="container mx-auto mb-4 flex w-full max-w-4xl items-center gap-2 p-2 px-6">
      <p className="grow text-sm text-neutral-300">
        The Digital Queer Collective's data platform
      </p>
      {session.data ? (
        // Signs out: a DQC session ends at /login, and a magic link's
        // reloads the page, signed out.
        <Button onClick={() => void signOut()}>
          <LogOutIcon strokeWidth={1.5} size={16} />
          <span className="sr-only">Sign Out</span>
        </Button>
      ) : (
        <TanstackLink
          to="/login"
          search={is_login ? undefined : { redirect: here }}
          title="Sign in"
        >
          <LogInIcon strokeWidth={1.5} size={16} aria-hidden />
          <span className="sr-only">Sign in</span>
        </TanstackLink>
      )}
    </footer>
  );
}
