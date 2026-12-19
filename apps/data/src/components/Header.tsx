import { auth_client } from "@dqc/auth/client";
import { isAdmin } from "@dqc/auth/shared";
import { Link as TanstackLink } from "@tanstack/react-router";
import { APP_NAME } from "@/lib/app";

const NAV_LINK_CLASSES =
  "text-sm text-neutral-300 hover:text-white hover:underline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white data-[status=active]:text-white";

export default function Header() {
  const session = auth_client.useSession();

  return (
    <header className="sticky top-0 z-10 w-full backdrop-blur-xl">
      <div className="container mx-auto flex min-h-12 max-w-4xl flex-wrap items-center gap-x-4 gap-y-1 p-2 px-4">
        <h1 className="font-bold lg:text-lg">
          <TanstackLink
            to="/dashboard"
            className="focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {APP_NAME}
          </TanstackLink>
        </h1>
        {isAdmin(session.data?.user) && (
          <nav
            aria-label="Admin"
            className="flex flex-wrap gap-x-4 gap-y-1 sm:ml-auto"
          >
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
            <TanstackLink to="/dashboard/users" className={NAV_LINK_CLASSES}>
              Users
            </TanstackLink>
          </nav>
        )}
      </div>
    </header>
  );
}
