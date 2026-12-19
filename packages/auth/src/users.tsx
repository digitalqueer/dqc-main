import { useConfirm } from "@dqc/ui/AlertDialog";
import Button from "@dqc/ui/Button";
import { CONTROL_CLASSES } from "@dqc/ui/InputField";
import { LocalTime } from "@dqc/ui/LocalTime";
import { useToast } from "@dqc/ui/Toast";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  BanIcon,
  SearchIcon,
  ShieldIcon,
  ShieldOffIcon,
  UndoIcon,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { ADMIN_ROLE, USER_ROLE } from "./shared";
import {
  banUser,
  setUserRole,
  type UserItem,
  type UsersPage,
  type UsersSearch,
  unbanUser,
} from "./users.functions";

export {
  listUsers,
  type UsersSearch,
  usersSearchSchema,
} from "./users.functions";

/** "1 person", "2 people". */
function people(n: number) {
  return `${n.toLocaleString("en-US")} ${n === 1 ? "person" : "people"}`;
}

function Badge({ children }: { children: string }) {
  return (
    <span className="border border-neutral-600 px-1 text-xs font-normal text-neutral-200">
      {children}
    </span>
  );
}

/** One person: who they are, how they sign in, and what can be done. */
function UserRow({
  item,
  on_change,
}: {
  item: UserItem;
  on_change: () => Promise<void>;
}) {
  const confirm = useConfirm();
  const toast = useToast();
  const set_role = useServerFn(setUserRole);
  const ban = useServerFn(banUser);
  const unban = useServerFn(unbanUser);
  const who = item.name || item.email;

  const act = async (
    action: () => Promise<unknown>,
    done: string,
    failed: string,
  ) => {
    try {
      await action();
      toast.success({ title: done });
    } catch (error) {
      toast.danger({
        title: failed,
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      await on_change();
    }
  };

  const make_admin = async () => {
    const confirmed = await confirm({
      title: `Make ${who} an admin?`,
      description:
        "They can use the whole dashboard, including this page. They keep signing in with DQC.",
      confirm_label: "Make admin",
    });
    if (!confirmed) return;
    await act(
      () => set_role({ data: { user_id: item.id, role: ADMIN_ROLE } }),
      `${who} is an admin`,
      `Couldn't make ${who} an admin`,
    );
  };

  const remove_admin = async () => {
    const confirmed = await confirm({
      title: `Remove ${who}'s admin role?`,
      description:
        "They lose the dashboard at once. Signing in with DQC again doesn't give it back; only an admin can.",
      confirm_label: "Remove admin",
      is_destructive: true,
    });
    if (!confirmed) return;
    await act(
      () => set_role({ data: { user_id: item.id, role: USER_ROLE } }),
      `${who} isn't an admin anymore`,
      `Couldn't remove ${who}'s admin role`,
    );
  };

  const ban_user = async () => {
    const confirmed = await confirm({
      title: `Ban ${who}?`,
      description:
        "They're signed out everywhere, and can't sign in again, by DQC or by email, until they're unbanned.",
      confirm_label: "Ban",
      is_destructive: true,
    });
    if (!confirmed) return;
    await act(
      () => ban({ data: { user_id: item.id } }),
      `Banned ${who}`,
      `Couldn't ban ${who}`,
    );
  };

  const unban_user = () =>
    act(
      () => unban({ data: { user_id: item.id } }),
      `${who} can sign in again`,
      `Couldn't unban ${who}`,
    );

  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 border border-neutral-700 p-2">
      <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          <span className="min-w-0 break-words">{who}</span>
          {item.isAdmin && <Badge>Admin</Badge>}
          {item.isBanned && <Badge>Banned</Badge>}
          {item.isYou && <Badge>You</Badge>}
        </p>
        <p className="text-sm break-words text-neutral-300">
          {item.name && <>{item.email} · </>}
          {item.signsInWithDqc ? "Signs in with DQC" : "Signs in by email"} ·
          Joined <LocalTime date={item.createdAt} />
          {item.isBanned && item.banExpires && (
            <>
              {" "}
              · Banned until <LocalTime date={item.banExpires} />
            </>
          )}
        </p>
      </div>
      {!item.isYou && (
        <div className="flex gap-1">
          {item.isAdmin ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void remove_admin()}
            >
              <ShieldOffIcon strokeWidth={1.5} size={14} aria-hidden />
              Remove Admin
            </Button>
          ) : (
            item.signsInWithDqc &&
            !item.isBanned && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void make_admin()}
              >
                <ShieldIcon strokeWidth={1.5} size={14} aria-hidden />
                Make Admin
              </Button>
            )
          )}
          {item.isBanned ? (
            <Button size="sm" variant="ghost" onClick={() => void unban_user()}>
              <UndoIcon strokeWidth={1.5} size={14} aria-hidden />
              Unban
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => void ban_user()}>
              <BanIcon strokeWidth={1.5} size={14} aria-hidden />
              Ban
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * The Users page's body: a search, a page of people, and the way to the
 * next. The route loads `data` with listUsers(usersSearchSchema), and
 * `on_search` navigates to a new search, so the URL keeps it.
 */
export function UserList({
  data,
  search,
  on_search,
}: {
  data: UsersPage;
  search: UsersSearch;
  on_search: (search: UsersSearch) => void;
}) {
  const router = useRouter();
  const [query, set_query] = useState(search.q ?? "");
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    on_search({ q: query.trim() || undefined });
  };

  return (
    <div className="flex flex-col gap-4">
      <search>
        <form className="flex flex-wrap items-center gap-2" onSubmit={submit}>
          <input
            type="search"
            aria-label="Search by name or email"
            placeholder="Name or email"
            value={query}
            onChange={(e) => set_query(e.target.value)}
            className={`${CONTROL_CLASSES} max-w-xs`}
          />
          <Button type="submit">
            <SearchIcon strokeWidth={1.5} size={16} aria-hidden />
            Search
          </Button>
        </form>
      </search>
      <p className="text-sm text-neutral-300" aria-live="polite">
        {search.q
          ? `${people(data.total)} match “${search.q}”`
          : `${people(data.total)} signed up`}
      </p>
      {data.users.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {data.users.map((item) => (
            <UserRow
              key={item.id}
              item={item}
              on_change={() => router.invalidate()}
            />
          ))}
        </ul>
      ) : (
        <p className="text-neutral-300 italic">Nobody here</p>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center gap-2 text-sm">
          <Button
            size="sm"
            disabled={data.page <= 1}
            onClick={() => on_search({ ...search, page: data.page - 1 })}
          >
            Previous
          </Button>
          <span>
            Page {data.page} of {pages}
          </span>
          <Button
            size="sm"
            disabled={data.page >= pages}
            onClick={() => on_search({ ...search, page: data.page + 1 })}
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}
