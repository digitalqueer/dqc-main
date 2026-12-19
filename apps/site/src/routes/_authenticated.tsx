import { requireAdmin } from "@dqc/auth/guard";
import { AlertDialogProvider } from "@dqc/ui/AlertDialog";
import { createFileRoute, Outlet } from "@tanstack/react-router";

// Hides the dashboard from anyone who isn't an admin, and gives its pages
// `user`. The data is protected by ensure_admin_middleware on each dashboard
// server function, not by this.
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: requireAdmin,
  head: () => ({
    // Signed-in pages; nothing here belongs in search results.
    meta: [{ name: "robots", content: "noindex" }],
  }),
  // Lets admin pages ask before deleting or leaving (see useConfirm).
  component: () => (
    <AlertDialogProvider>
      <Outlet />
    </AlertDialogProvider>
  ),
});
