import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const SENDER_DOMAIN = "notify.gedatajob.com";
const FROM_ADDRESS = `Automations <reports@${SENDER_DOMAIN}>`;

const EmailSchema = z.object({
  to: z.string().email(),
  subject: z.string().min(1).max(300),
  html: z.string().min(1).max(20000),
});

/** Queue a transactional email triggered by an automation action. */
export const sendAutomationEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => EmailSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { queueAppEmail } = await import("./emailQueue.server");
    await queueAppEmail(supabaseAdmin, {
      to: data.to, subject: data.subject, html: data.html, label: "automation", fromName: "Automations",
      idempotencyKey: `automation-${data.to}-${Date.now()}`,
    });
    return { ok: true };
  });
