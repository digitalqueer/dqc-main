import Dropdown from "@dqc/ui/Dropdown";
import { cn } from "@dqc/ui/utils";
import {
  type LinkComponentProps,
  Link as TanstackLink,
} from "@tanstack/react-router";
import { MenuIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { LinkIconGlyph } from "@/components/icons/LinkIconGlyph";
import type { MenuLink } from "@/lib/menu";
import { isSafeUrl } from "@/lib/rich-text";
import { getSite } from "@/lib/site";

interface HeaderProps extends ComponentProps<"header"> {
  title: string;
  onTitleRandomize: () => void;
  /** The menu set in the admin (Menu); the menu button is hidden when it's empty. */
  menu: MenuLink[];
}

/**
 * One menu item. A path on this site navigates within the app; another site
 * opens in a new tab.
 */
function MenuItem({ item }: { item: MenuLink }) {
  if (!isSafeUrl(item.href)) return null;
  const content = (
    <>
      <LinkIconGlyph icon={item.icon} />
      <span>{item.label}</span>
    </>
  );
  if (item.href.startsWith("/") && !item.href.includes("?")) {
    const [path, hash] = item.href.split("#");
    return (
      <Dropdown.Item
        as="link"
        to={path as LinkComponentProps["to"]}
        hash={hash || undefined}
      >
        {content}
      </Dropdown.Item>
    );
  }
  const is_external = /^https?:/i.test(item.href);
  return (
    <Dropdown.Item
      as="link"
      href={item.href}
      {...(is_external && { target: "_blank", rel: "noreferrer" })}
    >
      {content}
      {is_external && <span className="sr-only"> (opens in a new tab)</span>}
    </Dropdown.Item>
  );
}

export default function Header({
  title,
  onTitleRandomize,
  menu,
  className,
  ...props
}: HeaderProps) {
  return (
    <header
      className={cn(
        "group sticky top-0 z-10 w-full backdrop-blur-xl",
        className,
      )}
      {...props}
    >
      <div className="container mx-auto flex max-w-4xl items-center gap-4 p-2 px-4">
        {menu.length > 0 && (
          <Dropdown.Root>
            <Dropdown.Trigger size="icon" aria-label="Menu">
              <MenuIcon strokeWidth={1.5} aria-hidden />
            </Dropdown.Trigger>
            <Dropdown.Content className="mt-2 gap-2! p-3">
              {menu.map((item, index) => (
                // Items have no ids here; the order is what identifies them.
                // biome-ignore lint/suspicious/noArrayIndexKey: see above
                <MenuItem key={index} item={item} />
              ))}
            </Dropdown.Content>
          </Dropdown.Root>
        )}

        <h1 className="font-bold lg:text-lg" title={getSite().name}>
          <TanstackLink
            to="/"
            className="focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {title}
          </TanstackLink>
        </h1>
      </div>
    </header>
  );
}
