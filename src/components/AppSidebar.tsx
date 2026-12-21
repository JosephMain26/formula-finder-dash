import { Link, useLocation } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { isActivePath, sidebarNav } from "@/lib/navItems";
import { useBelowLg } from "@/hooks/use-below-lg";
import { AlertsBell } from "@/components/AlertsBell";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemePicker } from "@/components/theme/ThemeControls";
import { cn } from "@/lib/utils";

/** Desktop navigation (lg and up). Phones and tablets use the bottom bar instead. */
export function AppSidebar() {
  const { isAdmin, can, signOut } = useAuth();
  const pathname = useLocation({ select: (l) => l.pathname });
  const belowLg = useBelowLg();
  const items = sidebarNav({ isAdmin, can });

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col bg-sidebar text-sidebar-foreground lg:flex print:hidden">
      <Link to="/" className="px-5 pb-4 pt-6 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sidebar-ring" aria-label="Jobz Track home">
        <BrandLogo />
      </Link>
      <nav aria-label="Main" className="flex-1 overflow-y-auto py-2">
        {items.map(({ to, label, icon: Icon }) => {
          const active = isActivePath(pathname, to);
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-3 px-5 py-2.5 text-sm font-medium transition-opacity focus-visible:opacity-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring",
                active ? "bg-sidebar-accent opacity-100" : "opacity-[0.72] hover:opacity-100",
              )}
            >
              {active && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-track-blue" />}
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-sidebar-border p-2">
        {/* Below lg the home header shows the bell, so only one of the two is ever mounted. */}
        {!belowLg && <AlertsBell variant="sidebar" />}
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm font-medium">
          <span className="opacity-[0.72]">Theme</span>
          <ThemePicker tone="sidebar" labels={false} />
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium opacity-[0.72] transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Sign out
        </button>
      </div>
    </aside>
  );
}
