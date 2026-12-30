// Two-step sign-in: a session counts as verified only once it has a row in mfa_sessions,
// which the database rule mfa_ok() requires on every table. Service-role only.
import { getCookie, setCookie, deleteCookie } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { queueAppEmail } from "./emailQueue.server";

export type MfaMethod = "email" | "totp";
type Claims = Record<string, unknown>;

const admin = supabaseAdmin as any;
const COOKIE = "jt_td";
const DEVICE_DAYS = 30;
const CODE_MINUTES = 10;
const MAX_TRIES = 5;
const RESEND_SECONDS = 60;
const LOCK_MINUTES = 15;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sessionIdOf(claims: Claims): string {
  const sid = String(claims["session_id"] ?? "");
  if (!UUID.test(sid)) throw new Error("Please sign in again.");
  return sid;
}

const BLOCKED = "This email address is blocked.";

export async function isBlockedEmail(email: string): Promise<boolean> {
  const mail = email.trim().toLowerCase();
  if (!mail) return false;
  const { data } = await admin.from("blocked_emails").select("email").eq("email", mail).maybeSingle();
  return !!data;
}

/** A blocked address never gets (or keeps) a verified session. */
async function blockedSession(userId: string, claims: Claims): Promise<boolean> {
  if (!(await isBlockedEmail(String(claims["email"] ?? "")))) return false;
  await admin.rpc("revoke_user_sessions", { _user_id: userId });
  return true;
}

/** Blocks an address and signs out every account that uses it. */
export async function blockEmail(email: string): Promise<boolean> {
  const { error } = await admin.from("blocked_emails").upsert({ email }, { onConflict: "email" });
  if (error) return false;
  await admin.from("pending_invites").delete().ilike("email", email).is("accepted_at", null);
  const { data: users } = await admin.from("profiles").select("id").ilike("email", email);
  for (const u of users ?? []) await admin.rpc("revoke_user_sessions", { _user_id: u.id });
  return true;
}

export async function unblockEmail(email: string): Promise<boolean> {
  const { error } = await admin.from("blocked_emails").delete().eq("email", email);
  return !error;
}

async function isPassed(userId: string, sid: string): Promise<boolean> {
  const { data } = await admin.from("mfa_sessions").select("session_id").eq("session_id", sid).eq("user_id", userId).maybeSingle();
  return !!data;
}

async function markPassed(userId: string, sid: string, method: string) {
  const { error } = await admin.from("mfa_sessions").upsert({ session_id: sid, user_id: userId, method }, { onConflict: "session_id" });
  if (error) throw new Error("We couldn't finish signing you in. Please try again.");
}

export async function methodOf(userId: string): Promise<MfaMethod> {
  const { data } = await admin.from("mfa_settings").select("method").eq("user_id", userId).maybeSingle();
  return data?.method === "totp" ? "totp" : "email";
}

export async function hasTotp(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin.auth.admin.mfa.listFactors({ userId });
  return (data?.factors ?? []).some((f) => f.factor_type === "totp" && f.status === "verified");
}

async function rememberDevice(userId: string) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
  const { error } = await admin.from("mfa_trusted_devices").insert({
    user_id: userId,
    token_hash: await sha256(token),
    expires_at: new Date(Date.now() + DEVICE_DAYS * 86400_000).toISOString(),
  });
  if (error) return;
  setCookie(COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: DEVICE_DAYS * 86400 });
}

/** Whether this session passed the second step; a remembered device or an admin's one-time skip passes it here. */
export async function mfaState(userId: string, claims: Claims): Promise<{ passed: boolean; auto: boolean; method: MfaMethod }> {
  const sid = sessionIdOf(claims);
  const method = await methodOf(userId);
  if (await blockedSession(userId, claims)) return { passed: false, auto: false, method };
  if (await isPassed(userId, sid)) return { passed: true, auto: false, method };

  // The password (or Google) step succeeded, so the wrong-password counter starts over.
  const email = String(claims["email"] ?? "").toLowerCase();
  if (email) await admin.from("login_attempts").delete().eq("email", email);

  const token = getCookie(COOKIE);
  if (token) {
    const { data: device } = await admin.from("mfa_trusted_devices").select("id")
      .eq("user_id", userId).eq("token_hash", await sha256(token)).gt("expires_at", new Date().toISOString()).maybeSingle();
    if (device) {
      await markPassed(userId, sid, "device");
      return { passed: true, auto: true, method };
    }
  }

  const { data: skips } = await admin.from("mfa_skips").update({ used_at: new Date().toISOString() })
    .eq("user_id", userId).is("used_at", null).select("id");
  if (skips && skips.length) {
    await markPassed(userId, sid, "skip");
    return { passed: true, auto: true, method };
  }
  return { passed: false, auto: false, method };
}

export async function sendEmailCode(userId: string, claims: Claims): Promise<{ ok: boolean; retryIn: number; error?: string }> {
  const sid = sessionIdOf(claims);
  const email = String(claims["email"] ?? "");
  if (!email) return { ok: false, retryIn: 0, error: "Your account has no email address." };
  if (await blockedSession(userId, claims)) return { ok: false, retryIn: 0, error: BLOCKED };
  if ((await methodOf(userId)) === "totp") return { ok: false, retryIn: 0, error: "Use your authenticator app." };

  const { data: last } = await admin.from("mfa_email_codes").select("created_at").eq("user_id", userId)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (last) {
    const wait = RESEND_SECONDS - Math.floor((Date.now() - new Date(last.created_at).getTime()) / 1000);
    if (wait > 0) return { ok: false, retryIn: wait };
  }

  const code = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0");
  await admin.from("mfa_email_codes").delete().eq("user_id", userId);
  const { data: row, error } = await admin.from("mfa_email_codes").insert({
    user_id: userId,
    session_id: sid,
    code_hash: await sha256(`${userId}:${code}`),
    expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(),
  }).select("id").single();
  if (error || !row) return { ok: false, retryIn: 0, error: "We couldn't create a code. Please try again." };

  const html = `<p>Your Jobz Track sign-in code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p><p>It expires in ${CODE_MINUTES} minutes. If you didn't try to sign in, change your password.</p>`;
  const queued = await queueAppEmail(admin, {
    to: email,
    subject: `${code} is your Jobz Track sign-in code`,
    html,
    label: "sign_in_code",
    idempotencyKey: `sign-in-code-${row.id}`,
  }).catch(() => false);
  if (!queued) return { ok: false, retryIn: RESEND_SECONDS, error: "We couldn't email your code. Ask an admin to let you skip the code once." };
  return { ok: true, retryIn: RESEND_SECONDS };
}

export async function verifyEmailCode(userId: string, claims: Claims, code: string, remember: boolean): Promise<{ ok: boolean; error?: string }> {
  const sid = sessionIdOf(claims);
  if (await blockedSession(userId, claims)) return { ok: false, error: BLOCKED };
  const { data: row } = await admin.from("mfa_email_codes").select("id, code_hash, attempts, expires_at")
    .eq("user_id", userId).eq("session_id", sid).is("used_at", null)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!row || new Date(row.expires_at).getTime() < Date.now()) return { ok: false, error: "This code has expired. Request a new one." };
  if (row.attempts >= MAX_TRIES) return { ok: false, error: "Too many tries. Request a new code." };

  // Count the try first, so parallel guesses cannot exceed the limit.
  const { data: counted } = await admin.from("mfa_email_codes").update({ attempts: row.attempts + 1 })
    .eq("id", row.id).eq("attempts", row.attempts).select("id");
  if (!counted || !counted.length) return { ok: false, error: "Please try again." };

  if ((await sha256(`${userId}:${code}`)) !== row.code_hash) {
    const left = MAX_TRIES - row.attempts - 1;
    return { ok: false, error: left > 0 ? `Wrong code. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many tries. Request a new code." };
  }
  const { data: used } = await admin.from("mfa_email_codes").update({ used_at: new Date().toISOString() })
    .eq("id", row.id).is("used_at", null).select("id");
  if (!used || !used.length) return { ok: false, error: "This code was already used. Request a new one." };
  await markPassed(userId, sid, "email");
  if (remember) await rememberDevice(userId);
  return { ok: true };
}

/** After the authenticator code was accepted by the sign-in service (the session is then "aal2"). */
export async function completeTotp(userId: string, claims: Claims, remember: boolean): Promise<{ ok: boolean; error?: string }> {
  if (await blockedSession(userId, claims)) return { ok: false, error: BLOCKED };
  if (claims["aal"] !== "aal2") return { ok: false, error: "Enter the code from your authenticator app." };
  await markPassed(userId, sessionIdOf(claims), "totp");
  if (remember) await rememberDevice(userId);
  return { ok: true };
}

export async function setMethod(userId: string, method: MfaMethod): Promise<{ ok: boolean; error?: string }> {
  if (method === "totp" && !(await hasTotp(userId))) return { ok: false, error: "Set up an authenticator app first." };
  const { error } = await admin.from("mfa_settings").upsert({ user_id: userId, method, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  return error ? { ok: false, error: "We couldn't save that. Please try again." } : { ok: true };
}

export async function removeTotp(userId: string): Promise<{ ok: boolean; error?: string }> {
  const saved = await setMethod(userId, "email");
  if (!saved.ok) return saved;
  const { data } = await supabaseAdmin.auth.admin.mfa.listFactors({ userId });
  for (const f of data?.factors ?? []) {
    if (f.factor_type === "totp") await supabaseAdmin.auth.admin.mfa.deleteFactor({ id: f.id, userId });
  }
  return { ok: true };
}

/** Ends every session and forgets every remembered device of one user. */
export async function revokeSessions(userId: string): Promise<boolean> {
  const { error } = await admin.rpc("revoke_user_sessions", { _user_id: userId });
  return !error;
}

export function forgetThisDevice() {
  deleteCookie(COOKIE, { path: "/" });
}

export async function grantSkip(userId: string, grantedBy: string): Promise<boolean> {
  const { error } = await admin.from("mfa_skips").insert({ user_id: userId, granted_by: grantedBy });
  return !error;
}

/** For server functions that receive the access token as data (already verified by the caller). */
export async function assertMfaToken(accessToken: string, userId: string) {
  let claims: Claims = {};
  try {
    claims = JSON.parse(atob((accessToken.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    // handled below
  }
  const sid = String(claims["session_id"] ?? "");
  if (!UUID.test(sid) || !(await isPassed(userId, sid))) throw new Error("Two-step sign-in required. Please sign in again.");
}

export async function loginLockMinutes(email: string): Promise<number> {
  const { data } = await admin.from("login_attempts").select("locked_until").eq("email", email).maybeSingle();
  const until = data?.locked_until ? new Date(data.locked_until).getTime() : 0;
  return until > Date.now() ? Math.ceil((until - Date.now()) / 60_000) : 0;
}

export async function loginFailure(email: string): Promise<{ locked: boolean; left: number }> {
  if ((await loginLockMinutes(email)) > 0) return { locked: true, left: 0 };
  const { data } = await admin.from("login_attempts").select("failed, updated_at").eq("email", email).maybeSingle();
  const fresh = data && Date.now() - new Date(data.updated_at).getTime() < LOCK_MINUTES * 60_000;
  const failed = (fresh ? Number(data.failed) : 0) + 1;
  const locked = failed >= MAX_TRIES;
  await admin.from("login_attempts").upsert({
    email,
    failed: locked ? 0 : failed,
    locked_until: locked ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null,
    updated_at: new Date().toISOString(),
  }, { onConflict: "email" });
  return { locked, left: MAX_TRIES - failed };
}
