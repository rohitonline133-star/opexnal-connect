import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { supabase } from "@/integrations/supabase/client";
import { Toaster } from "@/components/ui/sonner";
import { LocaleProvider } from "@/components/opexnal/locale-provider";
import { getStoredLocale } from "@/lib/locale";
import { isRtlLocale } from "@/lib/supported-locales";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#0758ed" },
      { title: "Opexnal Connect" },
      {
        name: "description",
        content:
          "A global, mobile-first social platform for creators and communities to create, connect, and grow.",
      },
      { name: "author", content: "Opexnal Connect" },
      { property: "og:title", content: "Opexnal Connect" },
      {
        property: "og:description",
        content:
          "A global, mobile-first social platform for creators and communities to create, connect, and grow.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/branding/opexnal-official.webp", type: "image/webp" },
      { rel: "apple-touch-icon", href: "/branding/opexnal-official.webp" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    try {
      const savedLocale = getStoredLocale();
      document.documentElement.lang = savedLocale;
      document.documentElement.dir = isRtlLocale(savedLocale) ? "rtl" : "ltr";
      const colourEnabled = window.localStorage.getItem("opexnal-colour-enabled") === "true";
      const colourTheme = window.localStorage.getItem("opexnal-colour-theme") || "emerald";
      if (colourEnabled) document.documentElement.setAttribute("data-opexnal-theme", colourTheme);
      else document.documentElement.removeAttribute("data-opexnal-theme");
    } catch {
      // Theme preference storage is optional; keep the default app appearance.
    }
    setMounted(true);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  useEffect(() => {
    let active = true;
    let stopUpdateCheck: (() => void) | undefined;

    void import("@/lib/play-store-updates")
      .then(({ checkForPlayStoreUpdates }) => checkForPlayStoreUpdates())
      .then((cleanup) => {
        if (active) stopUpdateCheck = cleanup;
        else cleanup();
      })
      .catch(() => {
        // Native update support is optional; never block the web app.
      });

    return () => {
      active = false;
      stopUpdateCheck?.();
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
        {mounted && <Toaster position="top-center" />}
      </LocaleProvider>
    </QueryClientProvider>
  );
}
