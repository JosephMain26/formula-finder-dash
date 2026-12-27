import { createServerFn } from "@tanstack/react-start";
import { getRequest, getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

const TokenSchema = z.object({ token: z.string().min(10).max(120) });

const SignSchema = z.object({
  token: z.string().min(10).max(120),
  fullName: z.string().trim().min(2).max(120),
  signature: z.string().min(100).max(400000).refine((s) => s.startsWith("data:image/"), {
    message: "Invalid signature image",
  }),
});

const SAFE_COLUMNS =
  "id, kind, doc_number, client_name, client_email, client_phone, client_address, status, issue_date, due_date, tax_rate, notes, terms, discounts, subtotal, discount_total, tax_total, total, signer_name, signature_data_url, signed_ip, signed_at, signed_user_agent, share_expires_at, amount_paid, job_id, sender_name, sender_phone, sender_email, sender_address, sender_website, deposit_enabled, deposit_type, deposit_value, deposit_paid, deposit_paid_at, deposit_payment_method";

/** Public, read-only view of a shared estimate/invoice by share token. */
export const getPublicDocument = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => TokenSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await (supabaseAdmin as any)
      .from("billing_documents")
      .select(`${SAFE_COLUMNS}, photos`)
      .eq("share_token", data.token)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return { ok: false as const, reason: "not_found" as const };
    // The job id stays on the server; only the linked job's deposit status is shared.
    const { job_id, photos, ...doc } = row as Record<string, any>;
    let job_deposit: { deposit_received: boolean; deposit_amount: number; deposit_date: string | null } | null = null;
    if (job_id) {
      const { data: job } = await (supabaseAdmin as any)
        .from("jobs").select("deposit_received, deposit_amount, deposit_date").eq("id", job_id).maybeSingle();
      if (job?.deposit_received) {
        job_deposit = { deposit_received: true, deposit_amount: Number(job.deposit_amount) || 0, deposit_date: job.deposit_date ?? null };
      }
    }
    if (doc.share_expires_at && new Date(doc.share_expires_at).getTime() < Date.now()) {
      return { ok: false as const, reason: "expired" as const };
    }
    const photo_urls = (await Promise.all(
      (Array.isArray(photos) ? photos : []).filter((path): path is string => typeof path === "string" && !!path)
        .map(async (path) => {
          const { data: signed } = await supabaseAdmin.storage.from("check-photos").createSignedUrl(path, 3600);
          return signed?.signedUrl || "";
        }),
    )).filter(Boolean);
    // Payments the client made: date, type and amount only (no internal notes).
    let payments: { id: string; amount: number; method: string | null; paid_at: string; check_no: string | null }[] = [];
    if (doc.kind === "invoice") {
      const { data: paid } = await (supabaseAdmin as any)
        .from("invoice_payments").select("id, amount, method, paid_at, check_no")
        .eq("document_id", doc.id).order("paid_at").order("created_at");
      payments = ((paid as any[]) || []).map((p) => ({
        id: p.id, amount: Number(p.amount) || 0, method: p.method ?? null, paid_at: p.paid_at, check_no: p.check_no ?? null,
      }));
    }
    const { data: items } = await (supabaseAdmin as any)
      .from("billing_items")
      .select("id, item_name, description, qty, unit_price, discount_type, discount_value, sort_order, photo_path")
      .eq("document_id", doc.id)
      .order("sort_order");
    // Product photos live in private storage: hand the client short-lived links for this document's items only.
    const rows = await Promise.all(
      ((items as any[]) || []).map(async ({ photo_path, ...rest }) => {
        let photo_url: string | null = null;
        if (photo_path) {
          const { data: signed } = await supabaseAdmin.storage.from("product-photos").createSignedUrl(photo_path, 3600);
          photo_url = signed?.signedUrl ?? null;
        }
        return { ...rest, photo_url };
      }),
    );
    return { ok: true as const, doc, items: rows, job_deposit, photo_urls, payments };
  });

/** Client-side approval: records name, drawn signature, IP, time and device. */
export const signDocument = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => SignSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: doc, error } = await (supabaseAdmin as any)
      .from("billing_documents")
      .select("id, kind, doc_number, client_name, client_email, total, job_id, created_by, status, signed_at, share_expires_at, due_date, amount_paid, sender_name, sender_phone, deposit_enabled, deposit_type, deposit_value, deposit_paid, deposit_paid_at, deposit_payment_method")
      .eq("share_token", data.token)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!doc) return { ok: false as const, reason: "not_found" as const };
    if (doc.share_expires_at && new Date(doc.share_expires_at).getTime() < Date.now()) {
      return { ok: false as const, reason: "expired" as const };
    }
    if (doc.signed_at) return { ok: false as const, reason: "already_signed" as const };

    const forwarded = getRequestHeader("x-forwarded-for") || "";
    const ip =
      getRequestHeader("cf-connecting-ip") ||
      forwarded.split(",")[0]?.trim() ||
      getRequestHeader("x-real-ip") ||
      null;
    let ua = getRequestHeader("user-agent") || null;
    if (!ua) {
      try {
        ua = getRequest().headers.get("user-agent");
      } catch {
        ua = null;
      }
    }

    const { error: upErr } = await (supabaseAdmin as any)
      .from("billing_documents")
      .update({
        status: "approved",
        approval_mode: "client_signature",
        approved_at: new Date().toISOString(),
        approved_by: data.fullName,
        signer_name: data.fullName,
        signature_data_url: data.signature,
        signed_ip: ip,
        signed_at: new Date().toISOString(),
        signed_user_agent: ua,
      })
      .eq("id", doc.id);
    if (upErr) throw new Error(upErr.message);

    // Notify admins in-app and via email (best-effort so client approval always succeeds)
    try {
      const totalStr = `$${Number(doc.total || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const label = `${doc.doc_number || "Estimate"}`;
      const { data: alertRow } = await (supabaseAdmin as any).from("app_alerts").insert({
        title: `Estimate ${label} approved`,
        body: `${data.fullName} signed and approved ${label} (${totalStr})${doc.client_name ? ` for ${doc.client_name}` : ""}.`,
        job_id: doc.job_id || null,
        kind: "estimate_approved",
      }).select("id").maybeSingle();
      if (alertRow?.id) await (await import("@/lib/push.server")).pushAlert(supabaseAdmin, alertRow.id);

      const { data: adminRoles } = await (supabaseAdmin as any)
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin");
      const ids = new Set<string>(((adminRoles as any[]) || []).map((r) => r.user_id).filter(Boolean));
      if (doc.created_by) ids.add(doc.created_by);
      if (ids.size > 0) {
        const { data: profs } = await (supabaseAdmin as any)
          .from("profiles")
          .select("email")
          .in("id", Array.from(ids));
        // The client must only ever receive the estimate_approved_client thank-you email.
        const clientEmail = String(doc.client_email || "").trim().toLowerCase();
        const emails = Array.from(
          new Set(
            ((profs as any[]) || [])
              .map((p) => (p.email || "").trim().toLowerCase())
              .filter((e) => e && e !== clientEmail),
          ),
        );
        const { buildEmail, docEmailVars, EMAIL_TEMPLATES_KEY } = await import("@/lib/emailTemplates");
        const { data: setting } = await (supabaseAdmin as any)
          .from("app_settings").select("value").eq("key", EMAIL_TEMPLATES_KEY).maybeSingle();
        let jobDeposit = null;
        if (doc.job_id) {
          const { data: job } = await (supabaseAdmin as any)
            .from("jobs").select("deposit_received, deposit_amount, deposit_date, deposit_payment_method").eq("id", doc.job_id).maybeSingle();
          jobDeposit = job ?? null;
        }
        let origin = "";
        try { origin = new URL(getRequest().url).origin; } catch { origin = ""; }
        const vars = docEmailVars(
          {
            ...doc,
            total: Number(doc.total) || 0,
            amount_paid: Number(doc.amount_paid) || 0,
            deposit_enabled: !!doc.deposit_enabled,
            deposit_type: doc.deposit_type === "amount" ? "amount" : "percent",
            deposit_value: doc.deposit_value == null ? 50 : Number(doc.deposit_value) || 0,
            deposit_paid: !!doc.deposit_paid,
          },
          origin ? `${origin}/sign/${data.token}` : "",
          jobDeposit,
        );
        const { subject, html } = buildEmail(setting?.value?.templates, "estimate_approved_me", {
          ...vars,
          client_name: doc.client_name || "—",
          doc_number: label,
          signer_name: data.fullName,
          signed_at: new Date().toLocaleString("en-US"),
        });
        for (const to of emails) {
          await (await import("@/lib/emailQueue.server")).queueAppEmail(supabaseAdmin, {
            to, subject, html, label: "estimate_approved",
            idempotencyKey: `estimate-approved-${doc.id}-${to}`,
          });
        }
      }
    } catch (notifyErr) {
      console.error("Failed to send estimate approval notification:", notifyErr);
    }

    // Thank the client (best-effort; one email per document, separate from the internal notice above).
    try {
      const clientEmail = String(doc.client_email || "").trim().toLowerCase();
      if (doc.kind === "estimate" && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clientEmail)) {
        const { buildEmail, docEmailVars, EMAIL_TEMPLATES_KEY } = await import("@/lib/emailTemplates");
        const { data: setting } = await (supabaseAdmin as any)
          .from("app_settings").select("value").eq("key", EMAIL_TEMPLATES_KEY).maybeSingle();
        let jobDeposit = null;
        if (doc.job_id) {
          const { data: job } = await (supabaseAdmin as any)
            .from("jobs").select("deposit_received, deposit_amount, deposit_date, deposit_payment_method").eq("id", doc.job_id).maybeSingle();
          jobDeposit = job ?? null;
        }
        let origin = "";
        try { origin = new URL(getRequest().url).origin; } catch { origin = ""; }
        const { subject, html } = buildEmail(setting?.value?.templates, "estimate_approved_client", {
          ...docEmailVars(
            {
              ...doc,
              total: Number(doc.total) || 0,
              amount_paid: Number(doc.amount_paid) || 0,
              deposit_enabled: !!doc.deposit_enabled,
              deposit_type: doc.deposit_type === "amount" ? "amount" : "percent",
              deposit_value: doc.deposit_value == null ? 50 : Number(doc.deposit_value) || 0,
              deposit_paid: !!doc.deposit_paid,
            },
            origin ? `${origin}/sign/${data.token}` : "",
            jobDeposit,
          ),
          signer_name: data.fullName,
          signed_at: new Date().toLocaleString("en-US"),
        });
        await (await import("@/lib/emailQueue.server")).queueAppEmail(supabaseAdmin, {
          to: clientEmail, subject, html, label: "estimate_approved_client",
          idempotencyKey: `estimate-approved-client-${doc.id}`,
        });
      }
    } catch (thanksErr) {
      console.error("Failed to send estimate approval thank-you:", thanksErr);
    }

    return { ok: true as const };
  });
