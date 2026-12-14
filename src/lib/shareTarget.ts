// Text shared into the installed app (Android share sheet → /share) on its way to Parse message.

export const SHARE_MAX_CHARS = 5000;
const KEY = "share.pending";

type Shared = { title?: string | null; text?: string | null; url?: string | null };

/** Title + text + url joined into one message, skipping blanks and parts already contained in another. */
export function joinShared({ title, text, url }: Shared): string {
  const t = (title ?? "").trim();
  const body = (text ?? "").trim();
  const u = (url ?? "").trim();
  const parts: string[] = [];
  if (t && !body.includes(t)) parts.push(t);
  if (body) parts.push(body);
  if (u && !body.includes(u) && u !== t) parts.push(u);
  return parts.join("\n").slice(0, SHARE_MAX_CHARS);
}

/** Reads title/text/url from a query string such as "?text=…". */
export function sharedFromSearch(search: string): string {
  const p = new URLSearchParams(search);
  return joinShared({ title: p.get("title"), text: p.get("text"), url: p.get("url") });
}

/** Keeps the shared text across the sign-in redirect (same tab). */
export function stashShare(text: string) {
  if (!text) return;
  try { sessionStorage.setItem(KEY, text); } catch { /* storage unavailable */ }
}

/** Returns the waiting shared text once and forgets it. */
export function takeShare(): string {
  try {
    const v = sessionStorage.getItem(KEY) || "";
    if (v) sessionStorage.removeItem(KEY);
    return v;
  } catch {
    return "";
  }
}
