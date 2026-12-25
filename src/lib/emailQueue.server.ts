import { randomBytes } from "crypto";
import { EMAIL_SENDER_NAME } from "./emailSender";
import { withEmailLogo } from "./emailTemplates";

const SENDER_DOMAIN = "noreply.jobztrack.com";

/** Plain-text copy of an HTML email (the email service requires both). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(br|\/p|\/h[1-6]|\/tr|\/div|\/li)[^>]*>/gi, "\n")
    .replace(/<\/t[dh]>/gi, "  ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

/**
 * Queues one app email for one recipient through the project's email queue.
 * `admin` must be the service-role client. Skips suppressed addresses.
 * The queue needs both an idempotency key and the recipient's unsubscribe token.
 */
export async function queueAppEmail(
  admin: any,
  opts: { to: string; subject: string; html: string; label: string; idempotencyKey: string },
): Promise<boolean> {
  const to = opts.to.trim().toLowerCase();
  if (!to) return false;

  const { data: suppressed } = await admin.from("suppressed_emails").select("id").eq("email", to).limit(1);
  if (suppressed && suppressed.length) return false;

  let token: string | null = null;
  const { data: existing } = await admin
    .from("email_unsubscribe_tokens")
    .select("token, used_at")
    .eq("email", to)
    .maybeSingle();
  if (existing?.used_at) return false;
  if (existing?.token) token = existing.token;
  else {
    token = randomBytes(32).toString("hex");
    await admin.from("email_unsubscribe_tokens").upsert({ token, email: to }, { onConflict: "email", ignoreDuplicates: true });
    const { data: stored } = await admin.from("email_unsubscribe_tokens").select("token").eq("email", to).maybeSingle();
    token = stored?.token ?? token;
  }

  const { error } = await admin.rpc("enqueue_email", {
    queue_name: "transactional_emails",
    payload: {
      to,
      from: `${EMAIL_SENDER_NAME} <notifications@${SENDER_DOMAIN}>`,
      sender_domain: SENDER_DOMAIN,
      subject: opts.subject,
      html: withEmailLogo(opts.html),
      text: htmlToText(opts.html),
      label: opts.label,
      purpose: "transactional",
      queued_at: new Date().toISOString(),
      message_id: opts.idempotencyKey,
      idempotency_key: opts.idempotencyKey,
      unsubscribe_token: token,
    },
  });
  if (error) throw new Error(error.message);
  return true;
}
