import type { LinkComponentProps } from "@tanstack/react-router";
import type { VariantProps } from "class-variance-authority";
import type { ReactNode } from "react";
import type { buttonVariants } from "@/components/_ui/Button";
import Link from "@/components/_ui/Link";
import { isSafeUrl } from "@/lib/rich-text";

interface BlockLinkProps extends VariantProps<typeof buttonVariants> {
  /** As an editor typed it: a path on this site or a full URL. */
  url: string;
  className?: string;
  children: ReactNode;
}

/**
 * A link set in a block's fields. A path on this site navigates within the
 * app, as the site's own links do; another site opens in a new tab, as links
 * in rich text do. An unsafe URL shows its label without a link.
 */
export function BlockLink({ url, children, ...props }: BlockLinkProps) {
  const href = url.trim();
  if (!isSafeUrl(href)) return <span>{children}</span>;

  if (href.startsWith("/")) {
    const { pathname, search, hash } = new URL(href, "http://site.invalid");
    // The router takes search params per route, so a path with a query is
    // left to the browser.
    if (!search) {
      return (
        <Link
          {...props}
          to={pathname as LinkComponentProps["to"]}
          hash={hash ? hash.slice(1) : undefined}
        >
          {children}
        </Link>
      );
    }
  }

  const is_external = /^https?:/i.test(href);
  return (
    <Link
      {...props}
      href={href}
      {...(is_external && { target: "_blank", rel: "noreferrer" })}
    >
      {children}
      {is_external && <span className="sr-only"> (opens in a new tab)</span>}
    </Link>
  );
}
