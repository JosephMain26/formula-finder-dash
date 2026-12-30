import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getMfaState } from "@/lib/mfa.functions";
import { MfaChallenge } from "@/components/MfaChallenge";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { sharedFromSearch, stashShare } from "@/lib/shareTarget";

// Routes that don't require authentication
const PUBLIC_PATHS = ["/auth", "/upload", "/sign", "/privacy", "/terms", "/support", "/delete-account"];

const ACTIVE_KEY = "jt.lastActive";
const IDLE_LIMIT = 60 * 60_000;
const IDLE_WARN = 58 * 60_000;
function markActive() {
  try { localStorage.setItem(ACTIVE_KEY, String(Date.now())); } catch { /* storage unavailable */ }
}
function lastActive() {
  try { return Number(localStorage.getItem(ACTIVE_KEY)) || 0; } catch { return 0; }
}

/** Signs out after 60 minutes without activity (shared across tabs), with a warning 2 minutes before. */
function IdleSignOut() {
  const { signOut } = useAuth();
  useEffect(() => {
    if (!lastActive()) markActive();
    let warned: string | number | undefined;
    let touched = 0;
    const bump = () => {
      const now = Date.now();
      if (now - touched < 5000 || now - lastActive() >= IDLE_LIMIT) return;
      touched = now;
      markActive();
      if (warned !== undefined) { toast.dismiss(warned); warned = undefined; }
    };
    const tick = () => {
      const idle = Date.now() - lastActive();
      if (idle >= IDLE_LIMIT) {
        try { localStorage.removeItem(ACTIVE_KEY); } catch { /* ignore */ }
        toast.info("You were signed out after 60 minutes without activity.");
        void signOut();
      } else if (idle >= IDLE_WARN && warned === undefined) {
        warned = toast.warning("You will be signed out in 2 minutes because of inactivity.", {
          duration: 120_000,
          action: { label: "Stay signed in", onClick: () => { markActive(); warned = undefined; } },
        });
      }
    };
    tick();
    const timer = setInterval(tick, 20_000);
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    return () => {
      clearInterval(timer);
      events.forEach((e) => window.removeEventListener(e, bump));
    };
  }, [signOut]);
  return null;
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { user, loading, signOut } = useAuth();
  const checkMfa = useServerFn(getMfaState);
  const [mfa, setMfa] = useState<{ id: string; passed: boolean; method: "email" | "totp" } | null>(null);
  const wasPassed = useRef(false);
  const userId = user?.id;

  // Second sign-in step. Re-checked when the tab is shown again, so a sign-out from elsewhere takes effect here.
  useEffect(() => {
    wasPassed.current = false;
    if (!userId) { setMfa(null); return; }
    let off = false;
    const run = () => checkMfa().then((s) => {
      if (off) return;
      if (s.auto) { markActive(); window.location.reload(); return; }
      if (!s.passed && wasPassed.current) { void signOut(); return; }
      wasPassed.current = s.passed;
      setMfa({ id: userId, passed: s.passed, method: s.method });
    }).catch(() => {
      if (!off && !wasPassed.current) setMfa({ id: userId, passed: false, method: "email" });
    });
    void run();
    const onShow = () => { if (document.visibilityState === "visible") void run(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { off = true; document.removeEventListener("visibilitychange", onShow); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
  const location = useLocation();
  const navigate = useNavigate();

  const isPublic = PUBLIC_PATHS.some((p) => location.pathname === p || location.pathname.startsWith(p + "/"));

  // Text shared into the app survives the sign-in redirect and opens Parse message afterwards.
  useEffect(() => {
    if (location.pathname === "/share") stashShare(sharedFromSearch(window.location.search));
  }, [location.pathname]);

  useEffect(() => {
    if (loading) return;
    if (!user && !isPublic) {
      navigate({ to: "/auth", search: { redirect: location.pathname } as any });
    }
    if (user && location.pathname === "/auth") {
      navigate({ to: "/" });
    }
  }, [user, loading, isPublic, location.pathname, navigate]);

  if (loading || (user && !isPublic && mfa?.id !== user.id)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-sm text-muted-foreground">Loading…</div>
      </div>
    );
  }

  if (!user && !isPublic) {
    return null;
  }

  if (user && !isPublic && mfa && !mfa.passed) {
    return <MfaChallenge method={mfa.method} onPassed={() => { markActive(); window.location.reload(); }} />;
  }

  return <>{user && mfa?.passed ? <IdleSignOut /> : null}{children}</>;
}
