import { requireSession } from "@dqc/auth/guard";
import { AlertDialogProvider } from "@dqc/ui/AlertDialog";
import { createFileRoute, Outlet } from "@tanstack/react-router";

// Hides the admin pages from anyone signed out, and gives them `user`. The
// data is protected by ensure_auth_middleware on each admin server function,
// not by this.
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: requireSession,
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
