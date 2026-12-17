import Link from "@dqc/ui/Link";
import Main from "@dqc/ui/Main";
import { cn } from "@dqc/ui/utils";
import type { ComponentProps, CSSProperties } from "react";
import { getSite } from "@/lib/site";

/**
 * The site's logo, drawn in characters (lib/sites.ts). It's shown at its
 * usual size per breakpoint, or smaller when the art is too wide for the page
 * (see .ascii-logo in styles.css).
 */
function Logo({
  className,
  ...props
}: Omit<ComponentProps<"pre">, "children">) {
  const site = getSite();
  const columns = Math.max(
    ...site.logo_ascii_art.split("\n").map((line) => line.length),
  );
  return (
    <div className="@container flex w-full justify-center">
      <pre
        {...props}
        className={cn(
          "ascii-logo text-neutral-300 select-none [--logo-size:8px] md:leading-(--text-sm--line-height) md:[--logo-size:var(--text-sm)] lg:leading-(--text-base--line-height) lg:[--logo-size:var(--text-base)]",
          className,
        )}
        style={{ "--logo-columns": columns } as CSSProperties}
        title={site.name}
      >
        {site.logo_ascii_art}
      </pre>
    </div>
  );
}

export default function NotFound() {
  return (
    <Main>
      <div className="flex w-full flex-col items-center gap-4">
        <p>There is no such page.</p>
        <Link to="/">Go home</Link>
        <Logo />
      </div>
    </Main>
  );
}
