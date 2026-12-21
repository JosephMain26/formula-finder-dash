import { saveUserPrefs } from "@/lib/userPrefs";

/** The per-user colour theme: saved in user preferences (key "theme") and cached on the device. */
export type ThemeChoice = "light" | "dark" | "system";

export const THEME_CHOICES: { value: ThemeChoice; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

export const THEME_STORAGE_KEY = "jobz_theme";

/** Anything that is not a known choice (nothing saved yet included) means System. */
export function normalizeTheme(value: unknown): ThemeChoice {
  return value === "light" || value === "dark" ? value : "system";
}

/** Customer-facing estimate/invoice pages always stay light. */
export function isLightOnlyPath(pathname: string): boolean {
  return pathname === "/sign" || pathname.startsWith("/sign/");
}

/** Whether the page should be dark for this choice, device setting, page and print state. */
export function wantsDark(choice: ThemeChoice, systemDark: boolean, pathname: string, printing = false): boolean {
  if (printing || isLightOnlyPath(pathname)) return false;
  return choice === "dark" || (choice === "system" && systemDark);
}

/** Runs in <head> before the first paint so a saved dark theme never flashes light. Mirrors wantsDark. */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});var p=location.pathname;var d=(t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))&&p!=="/sign"&&p.indexOf("/sign/")!==0;document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

// ---- Browser state (call only from effects and event handlers) ----

let current: ThemeChoice = "system";
let printing = false;
let changes = 0;
const listeners = new Set<() => void>();

export function subscribeTheme(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}
export const getThemeSnapshot = (): ThemeChoice => current;
export const getServerThemeSnapshot = (): ThemeChoice => "system";
/** Counts explicit choices, so a slow preferences load does not undo a choice made meanwhile. */
export const themeChangeCount = () => changes;

export function applyTheme() {
  if (typeof document === "undefined") return;
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.classList.toggle("dark", wantsDark(current, systemDark, window.location.pathname, printing));
}

export function setThemePrinting(value: boolean) {
  printing = value;
  applyTheme();
}

/** Reads the device's cached choice. */
export function initTheme() {
  try { current = normalizeTheme(localStorage.getItem(THEME_STORAGE_KEY)); } catch { current = "system"; }
  applyTheme();
  listeners.forEach((cb) => cb());
}

/** Applies a choice on this device without saving it to the account. */
export function setLocalTheme(choice: ThemeChoice) {
  current = choice;
  try { localStorage.setItem(THEME_STORAGE_KEY, choice); } catch { /* private mode */ }
  applyTheme();
  listeners.forEach((cb) => cb());
}

/** The user's pick: applied at once and saved to their preferences so it follows them. */
export function chooseTheme(choice: ThemeChoice) {
  changes += 1;
  setLocalTheme(choice);
  saveUserPrefs({ theme: choice });
}
