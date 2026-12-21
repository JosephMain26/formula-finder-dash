import { MessagesDock } from "@/components/MessagesDock";
import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth-context";
import { AuthGate } from "@/components/AuthGate";
import { Toaster } from "@/components/ui/sonner";
import { useEffect } from "react";
import { BottomNav, useShowBottomNav } from "@/components/BottomNav";
import { AppSidebar } from "@/components/AppSidebar";
import { cn } from "@/lib/utils";
import { setupServiceWorker } from "@/lib/pwa";
import { ThemeSync } from "@/components/theme/ThemeControls";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">
          Page not found
        </h2>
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

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#1E1B4B" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Jobz Track" },
      { title: "Jobz Track | Real-time CRM for field service jobs" },
      { name: "description", content: "Track and manage service jobs with real-time calculations" },
      { name: "author", content: "Lovable" },
      { property: "og:title", content: "Jobz Track | Real-time CRM for field service jobs" },
      { property: "og:description", content: "Track and manage service jobs with real-time calculations" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:site", content: "@Lovable" },
      { name: "twitter:title", content: "Jobz Track | Real-time CRM for field service jobs" },
      { name: "twitter:description", content: "Track and manage service jobs with real-time calculations" },
      { property: "og:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/f4cf891e-89d0-4fcc-8e9c-846436d8c1ac/id-preview-6558003f--4cb4e9e4-f9f8-4c6c-8feb-d039de612a19.lovable.app-1777060071788.png" },
      { name: "twitter:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/f4cf891e-89d0-4fcc-8e9c-846436d8c1ac/id-preview-6558003f--4cb4e9e4-f9f8-4c6c-8feb-d039de612a19.lovable.app-1777060071788.png" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@400;600;700&display=swap",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png" },
      { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16x16.png" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    // The theme script sets the "dark" class before React loads, so the attribute may differ from the server's.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function AppFrame() {
  // Signed-in pages get the bottom bar below lg and the sidebar from lg up.
  const hasNav = useShowBottomNav();
  return (
    // Below lg the fixed bottom bar would cover the end of the page; from lg up the sidebar takes the left edge.
    <div className={cn(hasNav && "pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0 lg:pl-56 print:pb-0 print:pl-0")}>
      {hasNav && <AppSidebar />}
      <Outlet />
      <MessagesDock />
      <BottomNav />
    </div>
  );
}

function RootComponent() {
  useEffect(() => {
    void setupServiceWorker();
  }, []);
  return (
    <AuthProvider>
      <ThemeSync />
      <AuthGate>
        <AppFrame />
      </AuthGate>
      <Toaster />
    </AuthProvider>
  );
}
