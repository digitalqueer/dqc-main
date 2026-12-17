import { Link as TanstackLink } from "@tanstack/react-router";
import { APP_NAME } from "@/lib/app";

export default function Header() {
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
      </div>
    </header>
  );
}
