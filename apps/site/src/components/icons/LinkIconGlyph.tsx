import {
  BookOpenIcon,
  CalendarIcon,
  FileTextIcon,
  HammerIcon,
  HeartIcon,
  InfoIcon,
  LinkIcon,
  type LucideIcon,
  MailIcon,
  RssIcon,
  UsersIcon,
} from "lucide-react";
import type { LinkIcon as LinkIconName } from "@/lib/pages";
import BlueskyIcon from "./Bluesky";
import KoFiIcon from "./KoFi";

const LUCIDE_ICONS: Record<
  Exclude<LinkIconName, "bluesky" | "kofi">,
  LucideIcon
> = {
  link: LinkIcon,
  file: FileTextIcon,
  users: UsersIcon,
  hammer: HammerIcon,
  rss: RssIcon,
  info: InfoIcon,
  calendar: CalendarIcon,
  book: BookOpenIcon,
  mail: MailIcon,
  heart: HeartIcon,
};

/**
 * The icon a link was given (in a links block or the menu). Decorative: it's
 * always next to text that names the link.
 */
export function LinkIconGlyph({
  icon,
  className,
}: {
  icon: LinkIconName;
  className?: string;
}) {
  if (icon === "bluesky") return <BlueskyIcon className={className} />;
  if (icon === "kofi") return <KoFiIcon className={className} />;
  const Icon = LUCIDE_ICONS[icon];
  return <Icon className={className} strokeWidth={1.5} size={16} aria-hidden />;
}
