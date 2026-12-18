import { auth_client } from "@dqc/auth/client";
import { Link as TanstackLink } from "@tanstack/react-router";
import { APP_NAME } from "@/lib/app";

const NAV_LINK_CLASSES =
  "text-sm text-neutral-300 hover:text-white hover:underline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white data-[status=active]:text-white";

export default function Header() {
  const session = auth_client.useSession();

  return (
    <header className="sticky top-0 z-10 w-full backdrop-blur-xl">
      <div className="container mx-auto flex min-h-12 max-w-4xl items-center gap-4 p-2 px-4">
        <h1 className="font-bold lg:text-lg">
          <TanstackLink
            to="/dashboard"
            className="focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {APP_NAME}
          </TanstackLink>
        </h1>
        {session.data && (
          <nav aria-label="Admin" className="ml-auto flex gap-4">
            <TanstackLink
              to="/dashboard"
              activeOptions={{ exact: true }}
              className={NAV_LINK_CLASSES}
            >
              Dashboard
            </TanstackLink>
            <TanstackLink to="/dashboard/imports" className={NAV_LINK_CLASSES}>
              Imports
            </TanstackLink>
            <TanstackLink
              to="/dashboard/newsletters"
              className={NAV_LINK_CLASSES}
            >
              Newsletters
            </TanstackLink>
            <TanstackLink to="/dashboard/keys" className={NAV_LINK_CLASSES}>
              API Keys
            </TanstackLink>
            <TanstackLink to="/dashboard/jobs" className={NAV_LINK_CLASSES}>
              Jobs
            </TanstackLink>
          </nav>
        )}
      </div>
    </header>
  );
}
