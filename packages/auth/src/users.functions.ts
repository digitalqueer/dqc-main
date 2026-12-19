// The dashboards' Users page: everyone who has signed in, and the admin
// plugin's role and ban actions. Every function is admin-only.
import { createServerFn } from "@tanstack/react-start";
import {
  getRequestHeaders,
  setResponseStatus,
} from "@tanstack/react-start/server";
import { and, count, desc, eq, exists, ilike, or } from "drizzle-orm";
import * as z from "zod";
import { ensure_admin_middleware } from "./auth.middleware";
import { auth } from "./auth.server";
import { db } from "./database.server";
import { account, user } from "./schema.server";
import { ADMIN_ROLE, DQC_PROVIDER_ID, isAdmin, USER_ROLE } from "./shared";

/** Users a page. */
export const USERS_PAGE_SIZE = 50;

export const usersSearchSchema = z.object({
  q: z.string().trim().max(200).optional().catch(undefined),
  page: z.coerce.number().int().min(1).optional().catch(undefined),
});

export type UsersSearch = z.infer<typeof usersSearchSchema>;

const userIdSchema = z.object({ user_id: z.string().min(1).max(200) });

/** Responds 400 with `message`, for a request the page shouldn't make. */
function refuse(message: string): never {
  setResponseStatus(400);
  throw new Error(message);
}

/** Whether the user (a row's id, or an id) has signed in with DQC. */
function hasDqcAccount(user_id: typeof user.id | string) {
  return exists(
    db
      .select({ id: account.id })
      .from(account)
      .where(
        and(
          eq(account.userId, user_id),
          eq(account.providerId, DQC_PROVIDER_ID),
        ),
      ),
  ).mapWith(Boolean);
}

/** A page of users, newest first, matching `q` in their name or email. */
export const listUsers = createServerFn({ method: "GET" })
  .middleware([ensure_admin_middleware])
  .validator(usersSearchSchema)
  .handler(async ({ data: { q, page = 1 }, context }) => {
    // The search is literal: % and _ match themselves.
    const pattern = q ? `%${q.replace(/[\\%_]/g, "\\$&")}%` : null;
    const where = pattern
      ? or(ilike(user.email, pattern), ilike(user.name, pattern))
      : undefined;
    const [rows, [{ total }]] = await Promise.all([
      db
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          banned: user.banned,
          banReason: user.banReason,
          banExpires: user.banExpires,
          createdAt: user.createdAt,
          signsInWithDqc: hasDqcAccount(user.id),
        })
        .from(user)
        .where(where)
        .orderBy(desc(user.createdAt), user.id)
        .limit(USERS_PAGE_SIZE)
        .offset((page - 1) * USERS_PAGE_SIZE),
      db.select({ total: count() }).from(user).where(where),
    ]);
    const now = Date.now();
    return {
      users: rows.map((row) => ({
        ...row,
        isAdmin: isAdmin(row),
        // A ban that has run out ends at their next sign-in.
        isBanned:
          row.banned === true &&
          (!row.banExpires || row.banExpires.getTime() > now),
        isYou: row.id === context.user.id,
      })),
      total,
      page,
      pageSize: USERS_PAGE_SIZE,
    };
  });

export type UsersPage = Awaited<ReturnType<typeof listUsers>>;
export type UserItem = UsersPage["users"][number];

/**
 * Makes someone an admin, or not. Only people who sign in with DQC can be
 * admins (admins never sign in with a magic link), and nobody changes their
 * own role, so there's always an admin left.
 */
export const setUserRole = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware])
  .validator(userIdSchema.extend({ role: z.enum([ADMIN_ROLE, USER_ROLE]) }))
  .handler(async ({ data: { user_id, role }, context }) => {
    if (user_id === context.user.id) {
      refuse("You can't change your own role.");
    }
    if (role === ADMIN_ROLE) {
      const [found] = await db
        .select({ signsInWithDqc: hasDqcAccount(user_id) })
        .from(user)
        .where(eq(user.id, user_id));
      if (!found) refuse("That person isn't signed up anymore.");
      if (!found.signsInWithDqc) {
        refuse(
          "Only people who sign in with DQC can be admins. They can sign in with DQC once, then be made an admin.",
        );
      }
    }
    await auth.api.setRole({
      body: { userId: user_id, role },
      headers: getRequestHeaders(),
    });
  });

/**
 * Bans someone: they're signed out everywhere and can't sign in, by either
 * way, until they're unbanned. Nobody bans themselves.
 */
export const banUser = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware])
  .validator(userIdSchema)
  .handler(async ({ data: { user_id }, context }) => {
    if (user_id === context.user.id) refuse("You can't ban yourself.");
    await auth.api.banUser({
      body: { userId: user_id },
      headers: getRequestHeaders(),
    });
  });

/** Lets someone banned sign in again. */
export const unbanUser = createServerFn({ method: "POST" })
  .middleware([ensure_admin_middleware])
  .validator(userIdSchema)
  .handler(async ({ data: { user_id } }) => {
    await auth.api.unbanUser({
      body: { userId: user_id },
      headers: getRequestHeaders(),
    });
  });
