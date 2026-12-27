import {
  accountLabel, collapseSwaps, findDuplicateOrder, matchProductBySku, matchSupplierAccount, matchVendor, pctChange, pickCategory,
  priceChanged,
} from "./expenseMatch";
import { queueAppEmail } from "./emailQueue.server";

/**
 * Shared invoice-reading core. `db` is any Supabase client that may read and write
 * expenses: the signed-in admin/manager's client, or the service-role client for
 * invoices that arrive by email (no user session).
 */

const GATEWAY = "https://ai.gateway.lovable.dev/v1";

const invoiceSchema = {
  type: "object",
  properties: {
    vendor_name: { type: "string", description: "Name of the seller/vendor/store" },
    vendor_tax_id: { type: "string" },
    doc_type: {
      type: "string",
      enum: ["invoice", "acknowledgment", "credit_memo", "other"],
      description:
        "invoice = a bill for goods or services; acknowledgment = order acknowledgment / order confirmation / sales order sent before the invoice; credit_memo = credit or return memo; other = anything else",
    },
    invoice_number: {
      type: "string",
      description: "Invoice number. On an order acknowledgment, the order / sales order number.",
    },
    account_number: {
      type: "string",
      description:
        "The buyer's customer number / account number / bill-to number / sold-to number printed on the invoice, exactly as printed. Not the invoice number and not the PO number.",
    },
    customer_po: {
      type: "string",
      description: "Customer PO number / Purchase Order # / PO Number / Your Reference printed on the invoice",
    },
    invoice_date: { type: "string", description: "ISO date YYYY-MM-DD" },
    currency: { type: "string", description: "3-letter currency code" },
    subtotal: { type: "number" },
    tax_rate: { type: "number", description: "As a percent, e.g. 8.25" },
    tax_amount: { type: "number" },
    total: { type: "number" },
    suggested_account_hint: {
      type: "string",
      description:
        "The buyer's supplier account this invoice belongs to: MUST match one of the provided existing account names exactly when possible; otherwise omit",
    },
    expense_category: {
      type: "string",
      enum: ["parts_materials", "tools_equipment"],
      description:
        "tools_equipment ONLY when the purchase is clearly tools or equipment (drills, ladders, saws, meters…); parts_materials for everything else",
    },
    line_items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          description: { type: "string" },
          product_number: { type: "string", description: "SKU / product code / item # / part number printed on the line" },
          quantity: { type: "number" },
          unit_price: { type: "number" },
          line_total: { type: "number" },
        },
        required: ["description"],
        additionalProperties: false,
      },
    },
  },
  required: ["vendor_name", "total", "doc_type"],
  additionalProperties: false,
} as const;

const DOC_TYPES = ["invoice", "acknowledgment", "credit_memo", "other"];

/** Reads every uploaded page of an expense and fills its fields + line items with AI. */
export async function parseExpenseCore(
  db: any,
  expenseId: string,
  userId: string | null,
): Promise<{ pageCount: number; duplicateOf: string | null; alertsFor: string | null }> {
  const { data: pages } = await db
    .from("expense_attachments")
    .select("id, file_path, file_mime, position")
    .eq("expense_id", expenseId)
    .order("position");
  if (!pages || !pages.length) throw new Error("No files on this expense");

  const contentBlocks: any[] = [];
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const { data: signed } = await db.storage.from("expense-files").createSignedUrl(p.file_path, 300);
    if (!signed?.signedUrl) throw new Error(`Cannot read page ${i + 1}`);
    const fileRes = await fetch(signed.signedUrl);
    if (!fileRes.ok) throw new Error(`Failed to fetch page ${i + 1}`);
    const b64 = Buffer.from(await fileRes.arrayBuffer()).toString("base64");
    const mime = p.file_mime || "application/octet-stream";
    contentBlocks.push(
      mime === "application/pdf"
        ? { type: "file", file: { filename: `page-${i + 1}.pdf`, file_data: `data:${mime};base64,${b64}` } }
        : { type: "image_url", image_url: { url: `data:${mime};base64,${b64}` } },
    );
  }

  const { data: accounts } = await db.from("expense_accounts").select("id, name, number, kind, vendor_id");
  const accountList =
    (accounts ?? []).filter((a: any) => a.kind !== "category").map((a: any) => `${a.name}${a.number ? ` (account number ${a.number})` : ""}`).join(", ") ||
    "none configured";

  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new Error("Missing LOVABLE_API_KEY");

  const res = await fetch(`${GATEWAY}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "google/gemini-3.8-flash",
      messages: [
        {
          role: "system",
          content:
            "You extract invoice/receipt fields as strict JSON. The user may provide multiple pages of the SAME invoice — treat them as one document, merging line items across pages and using totals from the final page. Numbers are unformatted (no currency symbols or thousand separators). Dates in YYYY-MM-DD. Always set doc_type. Keep returned items as their own line with a negative quantity. If a field is unknown, omit it. tax_rate is a percent (e.g. 8.25).",
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Extract fields from this invoice (${pages.length} page${pages.length === 1 ? "" : "s"}). Always return account_number when a customer / account / bill-to number is printed. Existing supplier accounts (with their account numbers) to consider for suggested_account_hint: ${accountList}.`,
            },
            ...contentBlocks,
          ],
        },
      ],
      tools: [
        {
          type: "function",
          function: { name: "record_invoice", description: "Record structured invoice data", parameters: invoiceSchema },
        },
      ],
      tool_choice: { type: "function", function: { name: "record_invoice" } },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    if (res.status === 429) throw new Error("Rate limit — please try again in a minute.");
    if (res.status === 402) throw new Error("AI credits exhausted. Please add credits to continue.");
    throw new Error(`AI error [${res.status}]: ${errText}`);
  }

  const json = await res.json();
  const call = json.choices?.[0]?.message?.tool_calls?.[0];
  if (!call) throw new Error("AI returned no structured output");
  const parsed = JSON.parse(call.function.arguments);
  const docType: string = DOC_TYPES.includes(parsed.doc_type) ? parsed.doc_type : "other";
  parsed.doc_type = docType;
  // A warranty swap (returned + shipped) counts as one $0 item.
  const lineItems: any[] = collapseSwaps(Array.isArray(parsed.line_items) ? parsed.line_items : []);

  // Vendor: name or alias match (normalized), then "contains"; create only when nothing matches.
  let vendorId: string | null = null;
  let vendorName: string | null = parsed.vendor_name ?? null;
  if (parsed.vendor_name) {
    const { data: vendors } = await db.from("vendors").select("id, name, aliases");
    const existing = matchVendor((vendors as any[]) ?? [], parsed.vendor_name);
    if (existing) {
      vendorId = existing.id;
      vendorName = existing.name;
    } else {
      const { data: newVendor } = await db
        .from("vendors")
        .insert({ name: String(parsed.vendor_name).trim(), tax_id: parsed.vendor_tax_id ?? null, created_by: userId })
        .select("id")
        .single();
      vendorId = newVendor?.id ?? null;
    }
  }

  // Link each line to a saved product when its SKU equals the product number. Never creates products.
  async function saveLines(targetId: string) {
    if (!lineItems.length) return;
    const { data: products } = await db.from("products").select("id, sku").not("sku", "is", null);
    await db.from("expense_line_items").delete().eq("expense_id", targetId);
    const rows = lineItems.map((li: any, i: number) => {
      const productNumber = (li.product_number ?? "").toString().trim() || null;
      return {
        expense_id: targetId,
        description: (li.description ?? "").trim() || null,
        product_number: productNumber,
        product_id: matchProductBySku((products as any[]) ?? [], productNumber)?.id ?? null,
        quantity: li.quantity ?? 1,
        unit_price: li.unit_price ?? null,
        line_total: li.line_total ?? null,
        position: i,
      };
    });
    await db.from("expense_line_items").insert(rows);
  }

  // Same order already on file (e.g. an acknowledgment, then the invoice)? Keep ONE expense:
  // move this file onto it and drop the new draft. Same vendor only.
  const { data: self } = await db.from("expenses").select("status").eq("id", expenseId).maybeSingle();
  if (vendorId && self?.status === "draft") {
    const { data: others } = await db
      .from("expenses")
      .select("id, vendor_id, invoice_number, total, invoice_date, notes, ai_raw")
      .eq("vendor_id", vendorId)
      .neq("id", expenseId)
      .order("created_at")
      .limit(2000);
    const existing: any = findDuplicateOrder(
      {
        id: expenseId,
        vendor_id: vendorId,
        invoice_number: parsed.invoice_number ?? null,
        total: parsed.total ?? null,
        invoice_date: parsed.invoice_date ?? null,
      },
      (others as any[]) ?? [],
    );
    if (existing) {
      const { data: last } = await db
        .from("expense_attachments")
        .select("position")
        .eq("expense_id", existing.id)
        .order("position", { ascending: false })
        .limit(1);
      let position = Number(last?.[0]?.position ?? -1) + 1;
      for (const p of pages) {
        const { error } = await db
          .from("expense_attachments")
          .update({ expense_id: existing.id, position: position++ })
          .eq("id", p.id);
        if (error) throw new Error(error.message);
      }

      const label = docType === "other" ? "document" : docType.replace("_", " ");
      const noteLine = `Also received ${label} on ${new Date().toISOString().slice(0, 10)}`;
      const patch: Record<string, unknown> = { notes: [existing.notes, noteLine].filter(Boolean).join("\n") };
      // Invoice wins over the acknowledgment it follows.
      const invoiceWins = docType === "invoice" && existing.ai_raw?.doc_type === "acknowledgment";
      if (invoiceWins) {
        Object.assign(patch, {
          invoice_number: parsed.invoice_number ?? existing.invoice_number ?? null,
          invoice_date: parsed.invoice_date ?? existing.invoice_date ?? null,
          subtotal: parsed.subtotal ?? null,
          tax_rate: parsed.tax_rate ?? null,
          tax_amount: parsed.tax_amount ?? null,
          total: parsed.total ?? null,
          ai_raw: parsed,
        });
      }
      const { error: upErr } = await db.from("expenses").update(patch).eq("id", existing.id);
      if (upErr) throw new Error(upErr.message);
      if (invoiceWins) await saveLines(existing.id);

      await db.from("expenses").delete().eq("id", expenseId);
      return { pageCount: pages.length, duplicateOf: existing.id, alertsFor: invoiceWins ? existing.id : null };
    }
  }

  // Supplier account: the printed account number first, then the name hint; never a category.
  const account = matchSupplierAccount(
    (accounts as any[]) ?? [], vendorId, parsed.account_number, parsed.suggested_account_hint,
  );
  const accountId: string | null = account?.id ?? null;
  const accountName: string | null = account?.name ?? null;
  const categoryId: string | null = pickCategory((accounts as any[]) ?? [], parsed.expense_category)?.id ?? null;

  const refNo = parsed.invoice_number || parsed.customer_po || null;
  const subject = [accountName, vendorName, refNo ? `#${refNo}` : null].filter(Boolean).join(" — ") || null;

  await db
    .from("expenses")
    .update({
      vendor_id: vendorId,
      account_id: accountId,
      category_id: categoryId,
      invoice_number: parsed.invoice_number ?? null,
      customer_po: parsed.customer_po ?? null,
      subject,
      invoice_date: parsed.invoice_date ?? null,
      currency: parsed.currency ?? "USD",
      subtotal: parsed.subtotal ?? null,
      tax_rate: parsed.tax_rate ?? null,
      tax_amount: parsed.tax_amount ?? null,
      total: parsed.total ?? null,
      ai_raw: parsed,
    })
    .eq("id", expenseId);

  await saveLines(expenseId);

  return { pageCount: pages.length, duplicateOf: null, alertsFor: expenseId };
}

export interface PriceAlertDetail {
  product_name: string;
  previous_unit_price: number;
  new_unit_price: number;
  pct_change: number | null;
  previous_account: string;
  new_account: string;
  previous_invoice_date: string | null;
  cheapest_unit_price: number | null;
  cheapest_account: string;
}

interface Purchase {
  product_id: string;
  unit_price: number;
  expense_id: string;
  account_id: string | null;
  sortKey: string;
  invoice_date: string | null;
}

/**
 * Compares each linked line of this invoice with the most recent earlier purchase of
 * the same product (any account) and records a price alert when it differs by more
 * than $0.01. Also notes when another account has paid less for the product.
 * Re-running replaces this invoice's alerts.
 */
export async function checkPriceAlerts(db: any, expenseId: string): Promise<PriceAlertDetail[]> {
  await db.from("price_alerts").delete().eq("expense_id", expenseId);

  const { data: exp } = await db
    .from("expenses")
    .select("id, vendor_id, account_id, invoice_date, created_at")
    .eq("id", expenseId)
    .maybeSingle();
  if (!exp) return [];

  const { data: lineData } = await db
    .from("expense_line_items")
    .select("id, product_id, unit_price")
    .eq("expense_id", expenseId)
    .not("product_id", "is", null)
    // $0 lines (warranty swaps) and returns are not prices.
    .gt("unit_price", 0)
    .gt("quantity", 0)
    .order("position");
  const seen = new Set<string>();
  const lines = ((lineData as any[]) ?? []).filter((l) => {
    if (seen.has(l.product_id)) return false;
    seen.add(l.product_id);
    return true;
  });
  if (!lines.length) return [];

  const productIds = lines.map((l) => l.product_id as string);
  const history: Purchase[] = [];
  for (let i = 0; i < productIds.length; i += 20) {
    const { data } = await db
      .from("expense_line_items")
      .select("product_id, unit_price, expenses!inner(id, account_id, invoice_date, created_at)")
      .in("product_id", productIds.slice(i, i + 20))
      .neq("expense_id", expenseId)
      .gt("unit_price", 0)
      .gt("quantity", 0)
      .limit(1000);
    for (const r of (data as any[]) ?? []) {
      const created = String(r.expenses.created_at ?? "");
      history.push({
        product_id: r.product_id,
        unit_price: Number(r.unit_price),
        expense_id: r.expenses.id,
        account_id: r.expenses.account_id ?? null,
        invoice_date: r.expenses.invoice_date ?? null,
        sortKey: `${r.expenses.invoice_date ?? created.slice(0, 10)}|${created}`,
      });
    }
  }

  const thisCreated = String(exp.created_at ?? "");
  const thisDay = exp.invoice_date ?? thisCreated.slice(0, 10);

  const rows: any[] = [];
  for (const line of lines) {
    const newPrice = Number(line.unit_price);
    const purchases = history.filter((h) => h.product_id === line.product_id);
    const previous = purchases
      .filter((h) => h.sortKey.slice(0, 10) <= thisDay)
      .sort((a, b) => b.sortKey.localeCompare(a.sortKey))[0];
    if (!previous || !priceChanged(previous.unit_price, newPrice)) continue;

    // Cheapest price any other account ever paid for this product.
    const cheapest = purchases
      .filter((h) => h.account_id && h.account_id !== exp.account_id)
      .sort((a, b) => a.unit_price - b.unit_price)[0];
    const dearer = cheapest && newPrice - cheapest.unit_price > 0.01;

    rows.push({
      expense_id: expenseId,
      line_item_id: line.id,
      product_id: line.product_id,
      vendor_id: exp.vendor_id ?? null,
      account_id: exp.account_id ?? null,
      previous_unit_price: previous.unit_price,
      new_unit_price: newPrice,
      previous_expense_id: previous.expense_id,
      previous_account_id: previous.account_id,
      previous_invoice_date: previous.invoice_date,
      pct_change: pctChange(previous.unit_price, newPrice),
      cheapest_unit_price: dearer ? cheapest.unit_price : null,
      cheapest_account_id: dearer ? cheapest.account_id : null,
    });
  }
  if (!rows.length) return [];

  const { error } = await db.from("price_alerts").insert(rows);
  if (error) throw new Error(error.message);

  const [{ data: products }, { data: accounts }] = await Promise.all([
    db.from("products").select("id, name").in("id", rows.map((r) => r.product_id)),
    db.from("expense_accounts").select("id, name, number"),
  ]);
  const productName = new Map<string, string>(((products as any[]) ?? []).map((p) => [p.id, p.name]));
  const accountById = new Map<string, any>(((accounts as any[]) ?? []).map((a) => [a.id, a]));
  const label = (id: string | null) => (id ? accountLabel(accountById.get(id)) : "") || "No account";

  return rows.map((r) => ({
    product_name: productName.get(r.product_id) ?? "Product",
    previous_unit_price: r.previous_unit_price,
    new_unit_price: r.new_unit_price,
    pct_change: r.pct_change,
    previous_account: label(r.previous_account_id),
    new_account: label(r.account_id),
    previous_invoice_date: r.previous_invoice_date,
    cheapest_unit_price: r.cheapest_unit_price,
    cheapest_account: r.cheapest_account_id ? label(r.cheapest_account_id) : "",
  }));
}

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
const usd = (n: number | null) =>
  `$${Number(n ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * One email per invoice to the owner address, summarizing that invoice's price changes.
 * Costs are internal. Uses the service role.
 */
export async function emailPriceAlerts(expenseId: string, alerts: PriceAlertDetail[], appOrigin?: string): Promise<void> {
  if (!alerts.length) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = supabaseAdmin as any;

  const { data: exp } = await admin
    .from("expenses")
    .select("invoice_number, invoice_date, vendors(name)")
    .eq("id", expenseId)
    .maybeSingle();
  const to = process.env["PRICE_ALERT_EMAIL"]?.trim() || "maintenanceal24@gmail.com";

  const vendor = exp?.vendors?.name || "Supplier";
  const ref = exp?.invoice_number ? `invoice #${exp.invoice_number}` : "a new invoice";
  const cell = "padding:8px;border-bottom:1px solid #e5e7eb;font-size:13px;vertical-align:top";
  const rowsHtml = alerts
    .map((a) => {
      const up = a.new_unit_price > a.previous_unit_price;
      const pct = a.pct_change == null ? "" : ` (${a.pct_change > 0 ? "+" : ""}${a.pct_change}%)`;
      const accounts =
        a.previous_account === a.new_account ? esc(a.new_account) : `${esc(a.previous_account)} → ${esc(a.new_account)}`;
      const cheaper = a.cheapest_unit_price != null
        ? `<br><span style="color:#b45309">Cheaper elsewhere: ${esc(usd(a.cheapest_unit_price))} via ${esc(a.cheapest_account)}</span>`
        : "";
      return `<tr>
        <td style="${cell}"><strong>${esc(a.product_name)}</strong></td>
        <td style="${cell};white-space:nowrap">${esc(usd(a.previous_unit_price))} → <strong style="color:${up ? "#b91c1c" : "#15803d"}">${esc(usd(a.new_unit_price))}</strong>${esc(pct)}</td>
        <td style="${cell}">${accounts}${a.previous_invoice_date ? `<br><span style="color:#6b7280">Last bought ${esc(a.previous_invoice_date)}</span>` : ""}${cheaper}</td>
      </tr>`;
    })
    .join("");
  const link = appOrigin
    ? `<p style="margin:16px 0 0"><a href="${esc(appOrigin)}/expenses" style="color:#2563eb">Open Expenses</a> to review both invoices.</p>`
    : `<p style="margin:16px 0 0;color:#6b7280;font-size:13px">Open Expenses in your dashboard to review both invoices.</p>`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;padding:20px;background:#ffffff;color:#111827">
    <h2 style="margin:0 0 8px">Price changes on ${esc(ref)}</h2>
    <p style="margin:0 0 14px;color:#374151">${esc(vendor)}${exp?.invoice_date ? ` · ${esc(exp.invoice_date)}` : ""} · ${alerts.length} product${alerts.length === 1 ? "" : "s"} changed price.</p>
    <table style="width:100%;border-collapse:collapse">
      <thead><tr>
        <th style="${cell};text-align:left">Product</th><th style="${cell};text-align:left">Price</th><th style="${cell};text-align:left">Account</th>
      </tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    ${link}
  </div>`;

  await queueAppEmail(admin, {
    to,
    subject: `Price changes: ${vendor} ${ref} (${alerts.length})`,
    html,
    label: "price_alert",
    idempotencyKey: `price-alerts-${expenseId}-${to}`,
  });
}

/** Parse + price check + email, for callers that already verified who is asking. */
export async function processExpense(
  db: any,
  expenseId: string,
  userId: string | null,
  appOrigin?: string,
): Promise<{ pageCount: number; alertsCount: number; duplicateOf: string | null }> {
  const { pageCount, duplicateOf, alertsFor } = await parseExpenseCore(db, expenseId, userId);
  let alertsCount = 0;
  if (!alertsFor) return { pageCount, alertsCount, duplicateOf };
  try {
    const alerts = await checkPriceAlerts(db, alertsFor);
    alertsCount = alerts.length;
    if (alerts.length) {
      // Push first: it never throws, and says only the supplier and how many products changed.
      await (await import("./push.server")).pushPriceChange(alertsFor, alerts.length);
      await emailPriceAlerts(alertsFor, alerts, appOrigin);
    }
  } catch (e) {
    console.error("Price alert check failed:", e);
  }
  return { pageCount, alertsCount, duplicateOf };
}
