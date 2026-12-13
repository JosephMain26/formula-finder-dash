import { useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { LogOut, MoreHorizontal } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/lib/auth-context";
import { isActivePath, mobileNav } from "@/lib/navItems";
import { cn } from "@/lib/utils";

/** The bottom bar shows for signed-in people everywhere except sign-in and the client signing page. */
export function useShowBottomNav() {
  const { user } = useAuth();
  const pathname = useLocation({ select: (l) => l.pathname });
  return Boolean(user) && pathname !== "/auth" && !pathname.startsWith("/sign/");
}

const tabClass = (active: boolean) =>
  cn(
    "flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium leading-tight transition-colors",
    active ? "text-primary" : "text-muted-foreground hover:text-foreground",
  );

export function BottomNav() {
  const show = useShowBottomNav();
  const { user, role, isAdmin, can, signOut } = useAuth();
  const pathname = useLocation({ select: (l) => l.pathname });
  const [open, setOpen] = useState(false);

  if (!show) return null;

  const { tabs, more } = mobileNav({ isAdmin, can });
  const moreActive = more.some((m) => isActivePath(pathname, m.to));
  const close = () => setOpen(false);

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
      >
        <div className="mx-auto grid max-w-3xl" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
          {tabs.map((t) => {
            const active = isActivePath(pathname, t.to);
            return (
              <Link key={t.to} to={t.to} aria-current={active ? "page" : undefined} className={tabClass(active)}>
                <t.icon className={cn("h-5 w-5", active && "stroke-[2.5]")} />
                <span className="max-w-full truncate">{t.label}</span>
              </Link>
            );
          })}
          <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={tabClass(moreActive || open)}>
            <MoreHorizontal className="h-5 w-5" />
            <span>More</span>
          </button>
        </div>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:hidden"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="text-base">More</SheetTitle>
            <SheetDescription className="truncate text-xs">
              {user?.email}
              {role && <span className="ml-1 uppercase">· {role}</span>}
            </SheetDescription>
          </SheetHeader>

          {more.length > 0 && (
            <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {more.map((m) => {
                const active = isActivePath(pathname, m.to);
                return (
                  <Link
                    key={m.to}
                    to={m.to}
                    onClick={close}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-[72px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg border px-1 text-xs font-medium",
                      active ? "border-primary bg-primary/10 text-primary" : "bg-card hover:bg-accent",
                    )}
                  >
                    <m.icon className="h-5 w-5" />
                    <span className="max-w-full truncate">{m.label}</span>
                  </Link>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => { close(); void signOut(); }}
            className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border text-sm font-medium hover:bg-accent"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-1 text-xs text-muted-foreground">
            <Link to="/support" onClick={close} className="inline-flex min-h-11 items-center px-2 underline-offset-4 hover:underline">Support</Link>
            <Link to="/privacy" onClick={close} className="inline-flex min-h-11 items-center px-2 underline-offset-4 hover:underline">Privacy</Link>
            <Link to="/terms" onClick={close} className="inline-flex min-h-11 items-center px-2 underline-offset-4 hover:underline">Terms</Link>
            <Link to="/delete-account" onClick={close} className="inline-flex min-h-11 items-center px-2 underline-offset-4 hover:underline">Delete account</Link>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
