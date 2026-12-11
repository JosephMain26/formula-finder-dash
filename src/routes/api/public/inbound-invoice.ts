import { createFileRoute } from "@tanstack/react-router";
import { createHash, timingSafeEqual } from "crypto";
import { z } from "zod";

/**
 * Inbound supplier invoices (e.g. a Make.com scenario watching Gmail).
 * POST JSON { message_id, from, subject, received_at, attachments: [{ filename, mime, data_base64 }] }
 * with header `x-inbound-secret` equal to the INBOUND_INVOICE_SECRET secret.
 * Each PDF/image attachment becomes one draft expense, is read with AI and checked for price changes.
 * A document for an order already on file (same vendor + order number) is attached to that expense
 * and answers ok:false, skipped:"duplicate_order", existing_expense_id.
 * Duplicates and emails without invoice attachments answer 200 with ok:false so the sender does not retry.
 */

const MAX_BASE64 = 14_000_000; // ~10 MB per file

const Body = z.object({
  message_id: z.string().trim().min(1).max(500),
  from: z.string().max(500).nullish(),
  subject: z.string().max(1000).nullish(),
  received_at: z.string().max(100).nullish(),
  attachments: z
    .array(
      z.object({
        filename: z.string().max(500).nullish(),
        mime: z.string().max(200).nullish(),
        data_base64: z.string().max(MAX_BASE64).nullish(),
      }),
    )
    .max(20)
    .nullish(),
});

const EXT_MIME: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

function resolveMime(mime: string | null | undefined, filename: string | null | undefined): string | null {
  const m = String(mime ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (m === "application/pdf" || m.startsWith("image/")) return m;
  const ext = String(filename ?? "").split(".").pop()?.toLowerCase() ?? "";
  return EXT_MIME[ext] ?? null;
}

function secretsMatch(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export const Route = createFileRoute("/api/public/inbound-invoice")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const expected = process.env["INBOUND_INVOICE_SECRET"];
        if (!expected) return Response.json({ ok: false, error: "not_configured" }, { status: 503 });
        const given = request.headers.get("x-inbound-secret") ?? "";
        if (!given || !secretsMatch(given, expected)) {
          return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
        }

        let body: z.infer<typeof Body>;
        try {
          body = Body.parse(await request.json());
        } catch {
          return Response.json({ ok: false, error: "invalid_body" }, { status: 400 });
        }

        // Only PDF / image attachments are invoices. The key keeps one row per attachment of the email.
        const invoices = (body.attachments ?? [])
          .map((a, index) => ({
            key: index === 0 ? body.message_id : `${body.message_id}#${index}`,
            mime: resolveMime(a.mime, a.filename),
            data: String(a.data_base64 ?? "").replace(/^data:[^,]*,/, "").replace(/\s+/g, ""),
          }))
          .filter((a) => a.mime && a.data);
        if (!invoices.length) {
          return Response.json({ ok: false, skipped: "no_attachments", expense_ids: [], alerts_count: 0 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const admin = supabaseAdmin as any;
        const { processExpense } = await import("@/lib/expenseParse.server");

        const { data: existing } = await admin
          .from("expenses")
          .select("source_message_id")
          .in("source_message_id", invoices.map((a) => a.key));
        const done = new Set<string>(((existing as any[]) ?? []).map((r) => r.source_message_id));
        const todo = invoices.filter((a) => !done.has(a.key));
        if (!todo.length) {
          return Response.json({ ok: false, skipped: "duplicate", expense_ids: [], alerts_count: 0 });
        }

        // Owner: the seeded admin account, otherwise the first admin.
        let ownerId: string | null = null;
        const { data: seed } = await admin.from("admin_seed").select("email").order("created_at").limit(1);
        const seedEmail = seed?.[0]?.email;
        if (seedEmail) {
          const { data: prof } = await admin.from("profiles").select("id").ilike("email", seedEmail).limit(1);
          ownerId = prof?.[0]?.id ?? null;
        }
        if (!ownerId) {
          const { data: role } = await admin.from("user_roles").select("user_id").eq("role", "admin").order("created_at").limit(1);
          ownerId = role?.[0]?.user_id ?? null;
        }

        const origin = new URL(request.url).origin;
        const note = [
          body.from ? `Received by email from ${body.from}` : "Received by email",
          body.received_at ? `on ${body.received_at}` : null,
        ].filter(Boolean).join(" ");

        const expenseIds: string[] = [];
        let alertsCount = 0;
        let existingExpenseId: string | null = null;
        for (const att of todo) {
          const { data: created, error: insErr } = await admin
            .from("expenses")
            .insert({
              status: "draft",
              created_by: ownerId,
              source: "gmail",
              source_message_id: att.key,
              subject: body.subject ? body.subject.slice(0, 200) : null,
              notes: note,
            })
            .select("id")
            .single();
          if (insErr || !created) {
            // 23505 = another request already imported this attachment.
            if (insErr?.code !== "23505") console.error("Inbound invoice: could not create expense", insErr?.message);
            continue;
          }
          const expenseId = created.id as string;
          const mime = att.mime as string;
          const ext = mime === "application/pdf" ? "pdf" : (mime.split("/")[1] ?? "bin").replace("jpeg", "jpg");
          const path = `${expenseId}/0-${Date.now()}.${ext}`;
          const { error: upErr } = await admin.storage
            .from("expense-files")
            .upload(path, Buffer.from(att.data, "base64"), { contentType: mime, upsert: false });
          if (upErr) {
            console.error("Inbound invoice: upload failed", upErr.message);
            await admin.from("expenses").delete().eq("id", expenseId);
            continue;
          }
          await admin.from("expense_attachments").insert({ expense_id: expenseId, file_path: path, file_mime: mime, position: 0 });
          expenseIds.push(expenseId);
          try {
            const result = await processExpense(admin, expenseId, ownerId, origin);
            alertsCount += result.alertsCount;
            if (result.duplicateOf) {
              // Same order as an expense already on file: the file was added there, the draft is gone.
              existingExpenseId = result.duplicateOf;
              expenseIds.pop();
            }
          } catch (e) {
            // Stays as a draft to review by hand.
            console.error("Inbound invoice: AI read failed", e instanceof Error ? e.message : e);
          }
        }

        if (existingExpenseId && !expenseIds.length) {
          return Response.json({
            ok: false,
            skipped: "duplicate_order",
            existing_expense_id: existingExpenseId,
            expense_ids: [],
            alerts_count: alertsCount,
          });
        }
        return Response.json({
          ok: expenseIds.length > 0,
          expense_ids: expenseIds,
          alerts_count: alertsCount,
          ...(existingExpenseId ? { existing_expense_id: existingExpenseId } : {}),
        });
      },
    },
  },
});
