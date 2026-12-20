import { auth_client } from "@dqc/auth/client";
import { isAdmin } from "@dqc/auth/shared";
import Dropdown from "@dqc/ui/Dropdown";
import { cn } from "@dqc/ui/utils";
import {
  type LinkComponentProps,
  Link as TanstackLink,
} from "@tanstack/react-router";
import {
  ChartLineIcon,
  GaugeIcon,
  ImagesIcon,
  LayoutTemplateIcon,
  MenuIcon,
  UsersIcon,
} from "lucide-react";
import { type ComponentProps, useId } from "react";
import { LinkIconGlyph } from "@/components/icons/LinkIconGlyph";
import type { MenuLink } from "@/lib/menu";
import { isSafeUrl } from "@/lib/rich-text";
import { getSite } from "@/lib/site";

interface HeaderProps extends ComponentProps<"header"> {
  title: string;
  onTitleRandomize: () => void;
  /**
   * The menu set in the admin (Menu). The menu button is hidden when it's
   * empty, unless an admin is signed in.
   */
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

/**
 * The admin pages, for an admin signed in: what the dashboard's own header
 * used to link to, with the dashboard first.
 */
function AdminItems({ has_menu }: { has_menu: boolean }) {
  const label_id = useId();
  return (
    <nav
      aria-labelledby={label_id}
      className={cn("flex w-full flex-col gap-2", {
        "mt-1 border-t pt-3": has_menu,
      })}
    >
      <p id={label_id} className="text-xs text-neutral-400 uppercase">
        Admin
      </p>
      <Dropdown.Item as="link" to="/dashboard">
        <GaugeIcon strokeWidth={1.5} size={16} aria-hidden />
        <span>Dashboard</span>
      </Dropdown.Item>
      <Dropdown.Item as="link" to="/dashboard/pages">
        <LayoutTemplateIcon strokeWidth={1.5} size={16} aria-hidden />
        <span>Pages</span>
      </Dropdown.Item>
      <Dropdown.Item as="link" to="/dashboard/menu">
        <MenuIcon strokeWidth={1.5} size={16} aria-hidden />
        <span>Menu</span>
      </Dropdown.Item>
      <Dropdown.Item as="link" to="/dashboard/media">
        <ImagesIcon strokeWidth={1.5} size={16} aria-hidden />
        <span>Media Library</span>
      </Dropdown.Item>
      <Dropdown.Item as="link" to="/dashboard/users">
        <UsersIcon strokeWidth={1.5} size={16} aria-hidden />
        <span>Users</span>
      </Dropdown.Item>
      {/* A site without analytics has no Analytics page to go to. */}
      {getSite().analytics && (
        <Dropdown.Item as="link" to="/dashboard/analytics">
          <ChartLineIcon strokeWidth={1.5} size={16} aria-hidden />
          <span>Analytics</span>
        </Dropdown.Item>
      )}
    </nav>
  );
}

export default function Header({
  title,
  onTitleRandomize,
  menu,
  className,
  ...props
}: HeaderProps) {
  // In the browser, after the page loads (as the footer does): the server
  // renders every page as a visitor sees it.
  const session = auth_client.useSession();
  const is_admin = isAdmin(session.data?.user);

  return (
    <header
      className={cn(
        "group sticky top-0 z-10 w-full backdrop-blur-xl",
        className,
      )}
      {...props}
    >
      <div className="container mx-auto flex max-w-4xl items-center gap-4 p-2 px-4">
        {(menu.length > 0 || is_admin) && (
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
              {is_admin && <AdminItems has_menu={menu.length > 0} />}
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
