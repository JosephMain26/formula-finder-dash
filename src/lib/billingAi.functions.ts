import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";

const InputSchema = z.object({
  prompt: z.string().trim().min(3).max(1000, "Please keep your request to 1000 characters or fewer."),
  products: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        sku: z.string().nullable(),
        unit_price: z.number(),
        unit: z.string().nullable(),
      }),
    )
    .max(1000),
  clients: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        email: z.string().nullable(),
        phone: z.string().nullable(),
        address: z.string().nullable(),
      }),
    )
    .max(1000),
});

const ParsedSchema = z.object({
  kind: z.enum(["estimate", "invoice"]),
  client_id: z.string().nullable(),
  client_name: z.string().nullable(),
  client_email: z.string().nullable(),
  client_phone: z.string().nullable(),
  client_address: z.string().nullable(),
  notes: z.string().nullable(),
  tax_rate: z.number().nullable(),
  discounts: z.array(
    z.object({
      label: z.string(),
      type: z.enum(["fixed", "percent"]),
      value: z.number(),
    }),
  ),
  items: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      qty: z.number(),
      unit_price: z.number(),
      matched_product_id: z.string().nullable(),
    }),
  ),
});

export type ParsedBillingDraft = z.infer<typeof ParsedSchema>;

const JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "kind",
    "client_id",
    "client_name",
    "client_email",
    "client_phone",
    "client_address",
    "notes",
    "tax_rate",
    "discounts",
    "items",
  ],
  properties: {
    kind: { type: "string", enum: ["estimate", "invoice"] },
    client_id: { type: ["string", "null"] },
    client_name: { type: ["string", "null"] },
    client_email: { type: ["string", "null"] },
    client_phone: { type: ["string", "null"] },
    client_address: { type: ["string", "null"] },
    notes: { type: ["string", "null"] },
    tax_rate: { type: ["number", "null"] },
    discounts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "type", "value"],
        properties: {
          label: { type: "string" },
          type: { type: "string", enum: ["fixed", "percent"] },
          value: { type: "number" },
        },
      },
    },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "description", "qty", "unit_price", "matched_product_id"],
        properties: {
          name: { type: "string" },
          description: { type: "string" },
          qty: { type: "number" },
          unit_price: { type: "number" },
          matched_product_id: { type: ["string", "null"] },
        },
      },
    },
  },
} as const;

export const parseBillingPrompt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => InputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const [{ data: isAdmin }, { data: isMgr }] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "manager" }),
    ]);
    if (!isAdmin && !isMgr) throw new Error("Only admins and managers can create documents with AI.");

    const catalogText = data.products.length
      ? data.products
          .map((p) => `- id:${p.id} | name:${p.name}${p.sku ? ` | sku:${p.sku}` : ""} | price:${p.unit_price}${p.unit ? `/${p.unit}` : ""}`)
          .join("\n")
      : "(no saved products)";

    const clientsText = data.clients.length
      ? data.clients
          .map((c) => `- id:${c.id} | name:${c.name}${c.email ? ` | email:${c.email}` : ""}${c.phone ? ` | phone:${c.phone}` : ""}`)
          .join("\n")
      : "(no saved clients)";

    const instructions =
      "You parse a user's plain-language request into an estimate or invoice draft for a field-service company.\n" +
      "Rules:\n" +
      "1. Default kind to 'estimate' unless the user mentions invoice or bill.\n" +
      "2. If a requested item matches a saved product by name, synonym, or SKU, set matched_product_id to that exact product id; keep the user's requested unit_price if they specified one, otherwise use the saved product's unit_price.\n" +
      "3. If no saved product matches an item, set matched_product_id to null.\n" +
      "4. If the client matches a saved client by name/email/phone, set client_id to that exact client id and fill their details.\n" +
      "5. Default qty to 1 and unit_price to 0 when unspecified. Extract any discounts (percent or fixed) and tax_rate if mentioned.\n" +
      "6. Every item needs a short 'name' (what the item is, a few words) and a 'description' (the details the user gave, e.g. model, location, color, notes). If the user gave no extra detail, leave description empty.";

    const userMessage = `Saved products:\n${catalogText}\n\nSaved clients:\n${clientsText}\n\nRequest:\n${data.prompt}`;

    try {
      const stream = await streamResponse({
        model: "openai/gpt-6-astra",
        reasoning: { effort: "low" },
        instructions,
        input: userMessage,
        text: {
          format: {
            type: "json_schema",
            name: "billing_draft",
            strict: true,
            schema: JSON_SCHEMA,
          },
        },
      });

      let raw = "";
      for await (const ev of stream) {
        if (ev.type === "response.output_text.delta" && typeof ev.delta === "string") {
          raw += ev.delta;
        } else if (ev.type === "response.output_text.done" && !raw && typeof ev.text === "string") {
          raw = ev.text;
        }
      }

      const parsed = ParsedSchema.parse(JSON.parse(raw));
      return { ok: true as const, draft: parsed };
    } catch (err) {
      if (err instanceof GatewayError) {
        if (err.code === "payment_required") throw new Error("AI credits are exhausted.");
        if (err.code === "rate_limited") throw new Error("AI is busy right now. Please try again in a moment.");
        throw new Error(err.message || "AI request failed.");
      }
      throw err instanceof Error ? err : new Error("Could not understand that request. Please try rephrasing.");
    }
  });

const JobLinesInput = z.object({
  job: z.object({
    job_type: z.string().max(300).nullable(),
    comp_type: z.string().max(300).nullable(),
    price: z.number().nullable(),
    parts: z.number().nullable(),
    co_parts: z.number().nullable(),
    notes: z.string().max(4000).nullable(),
  }),
  products: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        sku: z.string().nullable(),
        unit_price: z.number(),
        category: z.string().nullable(),
      }),
    )
    .max(300),
});

const JobLinesSchema = z.object({
  items: z.array(
    z.object({
      description: z.string(),
      qty: z.number(),
      unit_price: z.number(),
      product_id: z.string().nullable(),
    }),
  ),
});

const JOB_LINES_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["description", "qty", "unit_price", "product_id"],
        properties: {
          description: { type: "string" },
          qty: { type: "number" },
          unit_price: { type: "number" },
          product_id: { type: ["string", "null"] },
        },
      },
    },
  },
} as const;

/**
 * Suggests estimate/invoice line items for a job. Nothing is saved: the caller cleans the
 * lines with buildJobLines (src/lib/jobDocLink.ts) and the user reviews them in the editor.
 */
export const draftJobLineItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => JobLinesInput.parse(input))
  .handler(async ({ data, context }) => {
    const [{ data: isAdmin }, { data: isMgr }] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "manager" }),
    ]);
    if (!isAdmin && !isMgr) throw new Error("Only admins and managers can create documents with AI.");

    const catalogText = data.products.length
      ? data.products
          .map((p) => `- id:${p.id} | name:${p.name}${p.sku ? ` | sku:${p.sku}` : ""} | price:${p.unit_price}${p.category ? ` | category:${p.category}` : ""}`)
          .join("\n")
      : "(no saved products)";

    const instructions =
      "You turn a field-service job into line items for an estimate or invoice.\n" +
      "Rules:\n" +
      "1. Add a saved product only when the job type or notes clearly mention it (by name, synonym or SKU): set product_id to that exact id, use the saved price as unit_price and the quantity the job states (default 1). When unsure, do not add the product.\n" +
      "2. Always add exactly one service/labor line with product_id null, described by the job type in a few words. Its unit_price is the job price minus the matched products (never below 0); when the job has no price, use 0.\n" +
      "3. 'parts' and 'co_parts' are internal parts costs, not client prices: never turn them into line items or prices.\n" +
      "4. Do not invent products, quantities or prices that the job does not state.";

    const j = data.job;
    const userMessage =
      `Saved products:\n${catalogText}\n\nJob:\n` +
      `- job type: ${j.job_type || "(none)"}\n- work type: ${j.comp_type || "(none)"}\n- job price: ${j.price ?? "(not set)"}\n` +
      `- parts (internal cost): ${j.parts ?? 0}\n- company parts (internal cost): ${j.co_parts ?? 0}\n- notes: ${j.notes || "(none)"}`;

    try {
      const stream = await streamResponse({
        model: "openai/gpt-6-astra",
        reasoning: { effort: "low" },
        instructions,
        input: userMessage,
        text: { format: { type: "json_schema", name: "job_line_items", strict: true, schema: JOB_LINES_JSON_SCHEMA } },
      });

      let raw = "";
      for await (const ev of stream) {
        if (ev.type === "response.output_text.delta" && typeof ev.delta === "string") {
          raw += ev.delta;
        } else if (ev.type === "response.output_text.done" && !raw && typeof ev.text === "string") {
          raw = ev.text;
        }
      }
      return { ok: true as const, items: JobLinesSchema.parse(JSON.parse(raw)).items };
    } catch (err) {
      if (err instanceof GatewayError) console.error("draftJobLineItems gateway error", err.code, err.message);
      else console.error("draftJobLineItems failed", err);
      return { ok: false as const, items: [] };
    }
  });
