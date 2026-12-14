import { useSyncExternalStore } from "react";

const QUERY = "(max-width: 1023.98px)";

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

/** True on phones and tablets (below the lg breakpoint); false on the server and on desktop. */
export function useBelowLg(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}

/** One-off check for event handlers and effects. */
export function isBelowLg(): boolean {
  return typeof window !== "undefined" && window.matchMedia(QUERY).matches;
}
