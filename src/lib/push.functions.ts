import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isHttpsEndpoint } from "./notificationTypes";
import { getVapidKeys, pushAlert, pushTest } from "./push.server";

const key = z.string().min(16).max(200).regex(/^[A-Za-z0-9_-]+=*$/);

/** The public half of the push keys, needed by the browser to subscribe. The private half never leaves the server. */
export const getPushPublicKey = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<{ publicKey: string }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return { publicKey: (await getVapidKeys(supabaseAdmin)).publicKey };
  });

/** Stores this browser for the signed-in user. A browser another user had turned on moves to the caller. */
export const savePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      endpoint: z.string().max(2000).refine(isHttpsEndpoint, "Push endpoints must use https"),
      p256dh: key,
      auth: key,
      userAgent: z.string().max(400).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin as any).from("push_subscriptions").upsert(
      { user_id: context.userId, endpoint: data.endpoint, p256dh: data.p256dh, auth: data.auth, user_agent: data.userAgent ?? null },
      { onConflict: "endpoint" },
    );
    if (error) console.error("save push subscription failed", error.message);
    return { ok: !error };
  });

/** Removes this browser for the signed-in user (their own rows only). */
export const removePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ endpoint: z.string().max(2000) }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const { error } = await (context.supabase as any)
      .from("push_subscriptions").delete().eq("endpoint", data.endpoint).eq("user_id", context.userId);
    return { ok: !error };
  });

/** Sends a test notification to the caller's own devices only. */
export const sendTestPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ sent: number; failed: number }> => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      return await pushTest(supabaseAdmin, context.userId);
    } catch (e) {
      console.error("test push failed", e instanceof Error ? e.message : e);
      return { sent: 0, failed: 1 };
    }
  });

/**
 * Pushes an alert the browser just created. Only the id is accepted: the text and recipients come from the database,
 * and the alert is claimed first, so calling this twice (or for an old alert) sends nothing.
 */
export const pushAlertNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ alertId: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await pushAlert(supabaseAdmin, data.alertId);
    return { ok: true };
  });
