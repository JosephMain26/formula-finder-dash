// Browser side of push notifications: this device's status, turning it on and off.
import { supabase } from "@/integrations/supabase/client";
import { getPushPublicKey, removePushSubscription, savePushSubscription } from "./push.functions";

export type PushStatus = "on" | "off" | "blocked" | "unsupported" | "ios_install" | "unavailable";

export const PUSH_STATUS_TEXT: Record<PushStatus, string> = {
  on: "On for this browser.",
  off: "Off for this browser.",
  blocked: "Blocked in your browser settings. Allow notifications for this site there, then turn it on here.",
  unsupported: "This browser does not support push notifications.",
  ios_install: "On iPhone and iPad, add Jobz Track to your Home Screen first (Share → Add to Home Screen), then open it from there.",
  unavailable: "Push notifications work in the published app only, not in this preview.",
};

function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
}

function keyBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(b64url.length / 4) * 4, "=");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function currentSubscription(): Promise<{ reg: ServiceWorkerRegistration | null; sub: PushSubscription | null }> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return { reg: null, sub: null };
  // The generated offline worker (published site only) also receives the pushes.
  const reg = (await navigator.serviceWorker.getRegistration("/")) ?? null;
  const sub = reg && "pushManager" in reg ? await reg.pushManager.getSubscription() : null;
  return { reg, sub };
}

export async function getPushStatus(): Promise<PushStatus> {
  if (typeof window === "undefined") return "unsupported";
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!supported) return isIos() && !isStandalone() ? "ios_install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const { reg, sub } = await currentSubscription();
  if (!reg) return "unavailable";
  if (!sub) return "off";
  // "On" means on for the signed-in person: a browser left on by someone else counts as off.
  const { data } = await (supabase as any).from("push_subscriptions").select("id").eq("endpoint", sub.endpoint).maybeSingle();
  return data ? "on" : "off";
}

/** Asks for permission, subscribes this browser and stores it for the signed-in user. */
export async function enablePush(): Promise<PushStatus> {
  const before = await getPushStatus();
  if (before !== "off") return before;
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "blocked" : "off";
  const { reg } = await currentSubscription();
  if (!reg) return "unavailable";
  const { publicKey } = await getPushPublicKey();
  const wanted = keyBytes(publicKey);
  let sub = await reg.pushManager.getSubscription();
  const existing = sub?.options.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
  if (sub && existing && (existing.length !== wanted.length || existing.some((v, i) => v !== wanted[i]))) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted });
  const json = sub.toJSON();
  const p256dh = json.keys?.["p256dh"];
  const auth = json.keys?.["auth"];
  if (!p256dh || !auth) throw new Error("This browser did not provide push keys.");
  const res = await savePushSubscription({ data: { endpoint: sub.endpoint, p256dh, auth, userAgent: navigator.userAgent.slice(0, 400) } });
  if (!res.ok) throw new Error("Could not save this device.");
  return "on";
}

/**
 * Turns push off for this browser. `removeFromAccount` also deletes the stored device while the session is still valid;
 * without it only the browser side is dropped (the server forgets the device the first time a push bounces).
 */
export async function disablePush(removeFromAccount = true): Promise<void> {
  try {
    const { sub } = await currentSubscription();
    if (!sub) return;
    if (removeFromAccount) {
      try {
        await removePushSubscription({ data: { endpoint: sub.endpoint } });
      } catch {
        // Still unsubscribe locally.
      }
    }
    await sub.unsubscribe();
  } catch {
    // Push is optional.
  }
}

/** For sign-out: never holds the sign-out up for more than a few seconds. */
export function disablePushBeforeSignOut(): Promise<void> {
  return Promise.race([disablePush(true), new Promise<void>((r) => setTimeout(r, 4000))]);
}
