import { requireSession } from "@dqc/auth/guard";
import { createFileRoute } from "@tanstack/react-router";

// Hides the admin pages from anyone signed out, and gives them `user`. The
// data is protected by ensure_auth_middleware on each admin server function,
// not by this.
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: requireSession,
});
