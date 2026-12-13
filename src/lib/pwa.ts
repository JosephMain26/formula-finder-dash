const SW_PATH = "/sw.js";
const PREVIEW_LABEL = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;
const LOVABLE_HOST_SUFFIXES = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"];

/** Hosts where the offline worker must never run (editor previews and dev hosts). */
export function isPreviewHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  const label = host.split(".")[0] ?? "";
  if (LOVABLE_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    if (PREVIEW_LABEL.test(label)) return true;
    if (/^project--.+-dev$/.test(label)) return true;
  }
  if (host === "lovableproject.com" || host.endsWith(".lovableproject.com")) return true;
  if (host === "lovableproject-dev.com" || host.endsWith(".lovableproject-dev.com")) return true;
  if (host === "beta.lovable.dev" || host.endsWith(".beta.lovable.dev")) return true;
  return false;
}

async function unregisterAppWorkers() {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    regs
      .filter((r) => {
        const url = (r.active ?? r.waiting ?? r.installing)?.scriptURL;
        return url ? new URL(url).pathname === SW_PATH : false;
      })
      .map((r) => r.unregister()),
  );
}

/** The only place the offline worker is registered. Published site only. */
export async function setupServiceWorker(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    let framed = false;
    try {
      framed = window.self !== window.top;
    } catch {
      framed = true;
    }
    const off = new URLSearchParams(window.location.search).get("sw") === "off";
    if (!import.meta.env.PROD || framed || off || isPreviewHost(window.location.hostname)) {
      await unregisterAppWorkers();
      return;
    }
    await navigator.serviceWorker.register(SW_PATH, { scope: "/" });
  } catch {
    // Offline support is optional; the app works without it.
  }
}
