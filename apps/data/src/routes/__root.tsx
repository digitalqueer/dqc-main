import { ToastProvider } from "@dqc/ui/Toast";
import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import { APP_NAME } from "@/lib/app";
import appCss from "../styles/styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      // Nothing here belongs in search results, the public datasets and the
      // newsletter archive included.
      { name: "robots", content: "noindex" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico" },
    ],
  }),
  shellComponent: RootDocument,
});

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className="root flex min-h-dvh flex-col bg-neutral-900 text-neutral-100">
        <Header />
        <ToastProvider placement="top">{children}</ToastProvider>
        <Footer />
        <Scripts />
      </body>
    </html>
  );
}
