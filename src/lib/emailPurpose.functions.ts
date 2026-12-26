import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { GatewayError, streamChatCompletion } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { buildPurposePrompt, changedExamples, cleanPurpose, itemsSummary, type PurposeExample } from "./emailPurpose";

/**
 * Suggests the "purpose" phrase for an estimate/invoice email. Reads the document as the signed-in
 * user and never fails the send flow: without an answer the purpose simply starts empty.
 */
export const suggestEmailPurpose = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ docId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const empty = { purpose: "", itemsSummary: "" };
    const [{ data: isAdmin }, { data: isMgr }] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "manager" }),
    ]);
    if (!isAdmin && !isMgr) return empty;

    const { data: doc } = await context.supabase
      .from("billing_documents").select("id, kind, notes, job_id").eq("id", data.docId).maybeSingle();
    if (!doc) return empty;
    const [{ data: items }, { data: job }, { data: rows }] = await Promise.all([
      context.supabase.from("billing_items").select("item_name, description, qty").eq("document_id", doc.id).order("sort_order"),
      doc.job_id
        ? context.supabase.from("jobs").select("job_type, notes").eq("id", doc.job_id).maybeSingle()
        : Promise.resolve({ data: null }),
      context.supabase
        .from("email_purpose_examples").select("ai_suggestion, final_purpose, items_summary")
        .order("created_at", { ascending: false }).limit(200),
    ]);
    const summary = itemsSummary(items ?? []);
    const prompt = buildPurposePrompt({
      kind: doc.kind, itemsSummary: summary, notes: doc.notes, jobType: job?.job_type ?? null, jobNotes: job?.notes ?? null,
      examples: changedExamples((rows ?? []) as PurposeExample[]),
    });

    try {
      const stream = await streamChatCompletion({
        model: "google/gemini-3.8-flash",
        messages: [
          { role: "system", content: prompt.system },
          { role: "user", content: prompt.user },
        ],
      });
      let raw = "";
      for await (const ev of stream) {
        const delta = ev.choices?.[0]?.delta?.content;
        if (typeof delta === "string") raw += delta;
      }
      return { purpose: cleanPurpose(raw), itemsSummary: summary };
    } catch (err) {
      if (err instanceof GatewayError) console.error("suggestEmailPurpose gateway error", err.code, err.message);
      else console.error("suggestEmailPurpose failed", err);
      return { purpose: "", itemsSummary: summary };
    }
  });
