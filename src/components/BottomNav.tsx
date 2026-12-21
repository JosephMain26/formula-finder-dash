import { useEffect, useRef, useState } from "react";
import { ThemePicker } from "@/components/theme/ThemeControls";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { LogOut, MoreHorizontal, Plus } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/lib/auth-context";
import { isActivePath, mobileNav, type NavItem, type QuickActionKey } from "@/lib/navItems";
import { notifyJobsChanged } from "@/lib/appEvents";
import { takeShare } from "@/lib/shareTarget";
import { ParseMessageDialog } from "@/components/ParseMessageDialog";
import { JobDialog } from "@/components/AddJobDialog";
import { cn } from "@/lib/utils";

/** The bottom bar shows for signed-in people everywhere except sign-in and the client signing page. */
export function useShowBottomNav() {
  const { user } = useAuth();
  const pathname = useLocation({ select: (l) => l.pathname });
  return Boolean(user) && pathname !== "/auth" && !pathname.startsWith("/sign/");
}

const LONG_PRESS_MS = 500;

const tabClass = (active: boolean) =>
  cn(
    "flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium leading-tight transition-colors",
    active ? "text-primary" : "text-muted-foreground hover:text-foreground",
  );

export function BottomNav() {
  const show = useShowBottomNav();
  const { user, role, isAdmin, can, signOut } = useAuth();
  const pathname = useLocation({ select: (l) => l.pathname });
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);

  // The existing flows the + button opens. Mounted on first use so pages don't pay for them up front.
  const [parse, setParse] = useState<{ mounted: boolean; open: boolean; text: string }>({ mounted: false, open: false, text: "" });
  const [job, setJob] = useState<{ mounted: boolean; open: boolean }>({ mounted: false, open: false });

  const { tabs, more, actions } = mobileNav({ isAdmin, can });
  const canParse = actions.some((a) => a.key === "parse");

  function openParse(text = "") {
    setParse({ mounted: true, open: true, text });
  }

  // Text shared into the app (see /share) opens Parse message once the user is signed in.
  const userId = user?.id;
  useEffect(() => {
    if (!userId || !canParse || pathname === "/share" || pathname === "/auth") return;
    const shared = takeShare();
    if (shared) setParse({ mounted: true, open: true, text: shared });
  }, [userId, canParse, pathname]);

  // Press and hold + (about half a second) jumps straight to Parse message.
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  function cancelPress() {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = null;
  }
  useEffect(() => cancelPress, []);
  function startPress() {
    longPressed.current = false;
    cancelPress();
    if (!canParse) return;
    pressTimer.current = setTimeout(() => {
      longPressed.current = true;
      try { navigator.vibrate?.(15); } catch { /* no haptics on this device */ }
      setPlusOpen(false);
      openParse();
    }, LONG_PRESS_MS);
  }
  function plusClick() {
    cancelPress();
    if (longPressed.current) { longPressed.current = false; return; }
    setPlusOpen(true);
  }

  function runAction(key: QuickActionKey) {
    setPlusOpen(false);
    // Let the sheet close first: two overlays swapping at once can leave the page unclickable.
    setTimeout(() => {
      if (key === "parse") openParse();
      else if (key === "job") setJob({ mounted: true, open: true });
      else navigate({ to: "/billing", search: { new: key } });
    }, 150);
  }

  if (!show) return null;

  const moreActive = more.some((m) => isActivePath(pathname, m.to));
  const close = () => setOpen(false);
  const hasPlus = actions.length > 0;
  // The + sits in the middle: two tabs before it, the rest and More after it.
  const left = hasPlus ? tabs.slice(0, 2) : tabs;
  const right = hasPlus ? tabs.slice(2) : [];

  const renderTab = (t: NavItem) => {
    const active = isActivePath(pathname, t.to);
    return (
      <Link key={t.to} to={t.to} aria-current={active ? "page" : undefined} className={tabClass(active)}>
        <t.icon className={cn("h-5 w-5", active && "stroke-[2.5]")} />
        <span className="max-w-full truncate">{t.label}</span>
      </Link>
    );
  };

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
      >
        <div
          className="mx-auto grid max-w-3xl"
          style={{ gridTemplateColumns: `repeat(${tabs.length + 1 + (hasPlus ? 1 : 0)}, minmax(0, 1fr))` }}
        >
          {left.map(renderTab)}
          {hasPlus && (
            <div className="flex items-start justify-center">
              <button
                type="button"
                aria-label={canParse ? "Add — press and hold for Parse message" : "Add"}
                aria-haspopup="dialog"
                onClick={plusClick}
                onPointerDown={startPress}
                onPointerUp={cancelPress}
                onPointerLeave={cancelPress}
                onPointerCancel={cancelPress}
                onContextMenu={(e) => e.preventDefault()}
                className="-mt-5 flex h-16 w-16 touch-manipulation select-none items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition-transform [-webkit-touch-callout:none] active:scale-95"
              >
                <Plus className="h-8 w-8" strokeWidth={2.5} />
              </button>
            </div>
          )}
          {right.map(renderTab)}
          <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={tabClass(moreActive || open)}>
            <MoreHorizontal className="h-5 w-5" />
            <span>More</span>
          </button>
        </div>
      </nav>

      <Sheet open={plusOpen} onOpenChange={setPlusOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:hidden"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="text-base">Create</SheetTitle>
            <SheetDescription className="text-xs">
              {canParse ? "Tip: press and hold + to jump straight to Parse message." : "Choose what to add."}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 flex flex-col gap-2">
            {actions.map((a) => {
              const primary = a.key === "parse";
              return (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => runAction(a.key)}
                  className={cn(
                    "flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 text-left text-base font-medium",
                    primary ? "border-primary bg-primary text-primary-foreground shadow-sm" : "bg-card hover:bg-accent",
                  )}
                >
                  <a.icon className="h-5 w-5 shrink-0" />
                  <span className="min-w-0 truncate">{a.label}</span>
                </button>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>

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

          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="text-sm font-medium">Theme</span>
            <ThemePicker className="min-w-0" />
          </div>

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

      {parse.mounted && (
        <ParseMessageDialog
          hideTrigger
          open={parse.open}
          onOpenChange={(v) => setParse((p) => ({ ...p, open: v, ...(v ? {} : { text: "" }) }))}
          initialText={parse.text}
          onJobSaved={notifyJobsChanged}
        />
      )}
      {job.mounted && (
        <JobDialog
          trigger={<span hidden />}
          open={job.open}
          onOpenChange={(v) => setJob((j) => ({ ...j, open: v }))}
          onJobSaved={notifyJobsChanged}
        />
      )}
    </>
  );
}
