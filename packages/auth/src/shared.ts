// What the server and the browser share: the provider, the roles, and how
// long a magic link works. Safe to import anywhere.

/** DQC's sign-in service, the one OAuth provider. */
export const DQC_PROVIDER_ID = "dqc";

/** The admin plugin's roles: admins use the dashboards, users don't (yet). */
export const ADMIN_ROLE = "admin";
export const USER_ROLE = "user";

/** How long a magic link works. */
export const MAGIC_LINK_MINUTES = 10;

/**
 * Whether `user` is an admin. The admin plugin keeps roles as a
 * comma-separated list, so "admin,user" counts too.
 */
export function isAdmin(user: { role?: string | null } | null | undefined) {
  return (
    user?.role?.split(",").some((role) => role.trim() === ADMIN_ROLE) ?? false
  );
}
