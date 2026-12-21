import { useEffect, useSyncExternalStore } from "react";
import { useLocation } from "@tanstack/react-router";
import { Monitor, Moon, Sun } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/lib/auth-context";
import { getPref, loadUserPrefs } from "@/lib/userPrefs";
import {
  applyTheme, chooseTheme, getServerThemeSnapshot, getThemeSnapshot, initTheme, normalizeTheme, setLocalTheme,
  setThemePrinting, subscribeTheme, themeChangeCount, THEME_CHOICES, type ThemeChoice,
} from "@/lib/theme";
import { cn } from "@/lib/utils";

const ICONS: Record<ThemeChoice, typeof Sun> = { light: Sun, dark: Moon, system: Monitor };

export function useTheme(): ThemeChoice {
  return useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);
}

/** Mounted once in the root: keeps the <html> "dark" class in step with the user's saved choice. */
export function ThemeSync() {
  const { user } = useAuth();
  const userId = user?.id;
  const pathname = useLocation({ select: (l) => l.pathname });

  useEffect(() => {
    initTheme();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystem = () => applyTheme();
    const before = () => setThemePrinting(true);
    const after = () => setThemePrinting(false);
    media.addEventListener("change", onSystem);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      media.removeEventListener("change", onSystem);
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  // Customer-facing pages stay light, so re-check on every page change.
  useEffect(() => { applyTheme(); }, [pathname]);

  // The saved choice follows the user to every device.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const before = themeChangeCount();
    void loadUserPrefs().then(() => {
      if (cancelled || themeChangeCount() !== before) return;
      setLocalTheme(normalizeTheme(getPref("theme")));
    });
    return () => { cancelled = true; };
  }, [userId]);

  return null;
}

/** Light / Dark / System switch. `tone="sidebar"` suits the navy sidebar. */
export function ThemePicker({ tone = "default", labels = true, className }: {
  tone?: "default" | "sidebar"; labels?: boolean; className?: string;
}) {
  const theme = useTheme();
  const sidebar = tone === "sidebar";
  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className={cn("inline-flex gap-1 rounded-lg p-1", sidebar ? "bg-sidebar-accent" : "bg-muted", className)}
    >
      {THEME_CHOICES.map(({ value, label }) => {
        const Icon = ICONS[value];
        const active = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={labels ? undefined : label}
            title={labels ? undefined : label}
            onClick={() => chooseTheme(value)}
            className={cn(
              "inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2",
              sidebar
                ? cn("focus-visible:ring-sidebar-ring", active ? "bg-sidebar-foreground/20 opacity-100" : "opacity-[0.72] hover:opacity-100")
                : cn("focus-visible:ring-ring", active ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"),
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            {labels && label}
          </button>
        );
      })}
    </div>
  );
}

/** Settings → My profile. */
export function AppearanceCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Theme</CardTitle>
        <CardDescription>
          Choose how Jobz Track looks for you. System follows your device. Your choice is saved to your account.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ThemePicker className="w-full max-w-sm" />
      </CardContent>
    </Card>
  );
}
