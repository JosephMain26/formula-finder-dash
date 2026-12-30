import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireMfa } from "./mfa.middleware";
import {
  mfaState, sendEmailCode, verifyEmailCode, completeTotp, methodOf, hasTotp, setMethod, removeTotp,
  revokeSessions, forgetThisDevice, grantSkip, loginLockMinutes, loginFailure, isBlockedEmail, blockEmail, unblockEmail,
} from "./mfa.server";

type Claims = Record<string, unknown>;
const emailInput = (d: unknown) => z.object({ email: z.string().trim().toLowerCase().email().max(255) }).parse(d);
const userInput = (d: unknown) => z.object({ userId: z.string().uuid() }).parse(d);
const rememberInput = z.object({ remember: z.boolean() });

async function requireAdmin(context: { supabase: any; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (data !== true) throw new Error("Only admins can do this.");
}

// The first-step functions below run before the second step, so they only use requireSupabaseAuth.
export const getMfaState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => mfaState(context.userId, context.claims as Claims));

export const sendMfaEmailCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => sendEmailCode(context.userId, context.claims as Claims));

export const verifyMfaEmailCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => rememberInput.extend({ code: z.string().regex(/^\d{6}$/) }).parse(d))
  .handler(async ({ context, data }) => verifyEmailCode(context.userId, context.claims as Claims, data.code, data.remember));

export const completeMfaTotp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => rememberInput.parse(d))
  .handler(async ({ context, data }) => completeTotp(context.userId, context.claims as Claims, data.remember));

export const getSecurityInfo = createServerFn({ method: "POST" })
  .middleware([requireMfa])
  .handler(async ({ context }) => ({ method: await methodOf(context.userId), hasTotp: await hasTotp(context.userId) }));

export const setMfaMethod = createServerFn({ method: "POST" })
  .middleware([requireMfa])
  .inputValidator((d: unknown) => z.object({ method: z.enum(["email", "totp"]) }).parse(d))
  .handler(async ({ context, data }) => setMethod(context.userId, data.method));

export const removeAuthenticator = createServerFn({ method: "POST" })
  .middleware([requireMfa])
  .handler(async ({ context }) => removeTotp(context.userId));

export const signOutEverywhere = createServerFn({ method: "POST" })
  .middleware([requireMfa])
  .handler(async ({ context }) => {
    const ok = await revokeSessions(context.userId);
    forgetThisDevice();
    return { ok };
  });

export const adminSignOutUser = createServerFn({ method: "POST" })
  .middleware([requireMfa])
  .inputValidator(userInput)
  .handler(async ({ context, data }) => {
    await requireAdmin(context);
    return { ok: await revokeSessions(data.userId) };
  });

export const adminSkipCodeOnce = createServerFn({ method: "POST" })
  .middleware([requireMfa])
  .inputValidator(userInput)
  .handler(async ({ context, data }) => {
    await requireAdmin(context);
    return { ok: await grantSkip(data.userId, context.userId) };
  });

export const adminBlockEmail = createServerFn({ method: "POST" })
  .middleware([requireMfa])
  .inputValidator(emailInput)
  .handler(async ({ context, data }) => {
    await requireAdmin(context);
    if (String((context.claims as Claims)["email"] ?? "").toLowerCase() === data.email) throw new Error("You cannot block your own email.");
    return { ok: await blockEmail(data.email) };
  });

export const adminUnblockEmail = createServerFn({ method: "POST" })
  .middleware([requireMfa])
  .inputValidator(emailInput)
  .handler(async ({ context, data }) => {
    await requireAdmin(context);
    return { ok: await unblockEmail(data.email) };
  });

// Sign-in form lockout (5 wrong passwords = 15 minutes). Public: nobody is signed in yet.
export const loginGate = createServerFn({ method: "POST" })
  .inputValidator(emailInput)
  .handler(async ({ data }) => ({ minutes: await loginLockMinutes(data.email), blocked: await isBlockedEmail(data.email) }));

export const loginFailed = createServerFn({ method: "POST" })
  .inputValidator(emailInput)
  .handler(async ({ data }) => loginFailure(data.email));
