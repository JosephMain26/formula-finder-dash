// Server-only push sending. Every export is best-effort: a push failure never breaks the action that caused it.
import {
  isNotificationKind, mayReceive, notificationUrl, sanitizePrefs, sanitizeRoleControls,
  NOTIFICATION_PREFS_KEY, ROLE_CONTROLS_KEY, type NotificationKind,
} from "./notificationTypes";
import { generateVapidKeys, sendWebPush, type VapidKeys } from "./webPush.server";

/** Contact the push services may use about our messages (required by the protocol). */
const PUSH_SUBJECT = "https://platform.jobztrack.com";

type Admin = any;
type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };
export type PushMessage = { title: string; body: string; url: string; tag?: string };

/** The signing keys, created once on first use and kept where only the service role can read them. */
export async function getVapidKeys(admin: Admin): Promise<VapidKeys> {
  const read = async () => {
    const { data } = await admin.from("push_config").select("public_key, private_jwk").eq("id", true).maybeSingle();
    return data as { public_key: string; private_jwk: JsonWebKey } | null;
  };
  let row = await read();
  if (!row) {
    const keys = await generateVapidKeys();
    // The first writer wins; everyone then reads the stored pair.
    await admin.from("push_config").upsert(
      { id: true, public_key: keys.publicKey, private_jwk: keys.privateJwk },
      { onConflict: "id", ignoreDuplicates: true },
    );
    row = await read();
  }
  if (!row) throw new Error("Push keys are unavailable");
  return { publicKey: row.public_key, privateJwk: row.private_jwk };
}

/** Sends one message to these devices, a few at a time, and forgets devices the push service says are gone. */
export async function sendToSubscriptions(admin: Admin, subs: Sub[], message: PushMessage): Promise<{ sent: number; failed: number }> {
  if (subs.length === 0) return { sent: 0, failed: 0 };
  const vapid = await getVapidKeys(admin);
  const payload = JSON.stringify({
    title: message.title.slice(0, 120),
    body: message.body.slice(0, 300),
    url: message.url,
    ...(message.tag ? { tag: message.tag } : {}),
  });
  let sent = 0;
  let failed = 0;
  const gone: string[] = [];
  for (let i = 0; i < subs.length; i += 5) {
    await Promise.all(subs.slice(i, i + 5).map(async (s) => {
      const status = await sendWebPush(s, payload, vapid, PUSH_SUBJECT);
      if (status >= 200 && status < 300) sent++;
      else {
        failed++;
        if (status === 404 || status === 410) gone.push(s.id);
      }
    }));
  }
  if (gone.length) await admin.from("push_subscriptions").delete().in("id", gone);
  return { sent, failed };
}

/** Devices whose owner may receive this type: role permission + job ownership + personal switch. */
async function recipients(admin: Admin, kind: NotificationKind, jobId: string | null): Promise<Sub[]> {
  const { data: subRows } = await admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").limit(1000);
  const subs = (subRows ?? []) as Sub[];
  if (subs.length === 0) return [];
  const userIds = [...new Set(subs.map((s) => s.user_id))];

  const [{ data: roleRows }, { data: prefRows }, { data: setting }] = await Promise.all([
    admin.from("user_roles").select("user_id, role").in("user_id", userIds),
    admin.from("user_preferences").select("user_id, prefs").in("user_id", userIds),
    admin.from("app_settings").select("value").eq("key", ROLE_CONTROLS_KEY).maybeSingle(),
  ]);
  const controls = sanitizeRoleControls(setting?.value);

  // Same ownership rule as home_jobs(): the job's technician is the technician record linked to the user.
  const owners = new Set<string>();
  if (jobId) {
    const { data: job } = await admin.from("jobs").select("tech_name").eq("id", jobId).maybeSingle();
    if (job?.tech_name) {
      const { data: techs } = await admin.from("technicians").select("user_id").eq("tech_name", job.tech_name).not("user_id", "is", null);
      for (const t of (techs ?? []) as { user_id: string }[]) owners.add(t.user_id);
    }
  }

  const rolesByUser = new Map<string, string[]>();
  for (const r of (roleRows ?? []) as { user_id: string; role: string }[]) {
    rolesByUser.set(r.user_id, [...(rolesByUser.get(r.user_id) ?? []), String(r.role)]);
  }
  const prefsByUser = new Map<string, unknown>();
  for (const p of (prefRows ?? []) as { user_id: string; prefs: any }[]) prefsByUser.set(p.user_id, p.prefs?.[NOTIFICATION_PREFS_KEY]);

  return subs.filter((s) =>
    mayReceive({
      roles: rolesByUser.get(s.user_id) ?? [],
      kind,
      controls,
      prefs: sanitizePrefs(prefsByUser.get(s.user_id)),
      ownsJob: owners.has(s.user_id),
    }),
  );
}

/**
 * Pushes one alert, at most once: the alert is claimed through `pushed_at` first, and its text is read from the database.
 */
export async function pushAlert(admin: Admin, alertId: string): Promise<void> {
  try {
    const { data } = await admin
      .from("app_alerts")
      .update({ pushed_at: new Date().toISOString() })
      .eq("id", alertId)
      .is("pushed_at", null)
      .select("id, title, body, kind, job_id");
    const alert = (data ?? [])[0] as { id: string; title: string; body: string | null; kind: string | null; job_id: string | null } | undefined;
    // Cost data is never an alert row, so price_change is refused here.
    if (!alert || !isNotificationKind(alert.kind) || alert.kind === "price_change") return;
    const subs = await recipients(admin, alert.kind, alert.job_id);
    await sendToSubscriptions(admin, subs, {
      title: alert.title,
      body: alert.body ?? "",
      url: notificationUrl(alert.kind, alert.job_id),
      tag: alert.id,
    });
  } catch (e) {
    console.error("push alert failed", e instanceof Error ? e.message : e);
  }
}

/** Safety net for the reminders cron: alerts from the last hour that were never pushed. */
export async function pushPendingAlerts(admin: Admin): Promise<number> {
  try {
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { data } = await admin
      .from("app_alerts").select("id").is("pushed_at", null).gte("created_at", since)
      .order("created_at", { ascending: true }).limit(50);
    const ids = ((data ?? []) as { id: string }[]).map((r) => r.id);
    for (const id of ids) await pushAlert(admin, id);
    return ids.length;
  } catch (e) {
    console.error("push pending alerts failed", e instanceof Error ? e.message : e);
    return 0;
  }
}

/** Supplier price changes: admins and managers only, supplier and count only, never a price and never an alert row. */
export async function pushPriceChange(expenseId: string, changed: number): Promise<void> {
  try {
    if (changed <= 0) return;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as Admin;
    const { data: exp } = await admin.from("expenses").select("vendors(name)").eq("id", expenseId).maybeSingle();
    const subs = await recipients(admin, "price_change", null);
    await sendToSubscriptions(admin, subs, {
      title: "Supplier price changes",
      body: `${exp?.vendors?.name || "Supplier"}: ${changed} product${changed === 1 ? "" : "s"} changed price`,
      url: notificationUrl("price_change"),
      tag: `price-${expenseId}`,
    });
  } catch (e) {
    console.error("push price change failed", e instanceof Error ? e.message : e);
  }
}

/** Test message to one person's own devices only. */
export async function pushTest(admin: Admin, userId: string): Promise<{ sent: number; failed: number }> {
  const { data } = await admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").eq("user_id", userId);
  return sendToSubscriptions(admin, (data ?? []) as Sub[], {
    title: "Jobz Track",
    body: "Test notification — push is working on this device.",
    url: "/settings?tab=notifications",
    tag: "test",
  });
}
