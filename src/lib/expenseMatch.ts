/**
 * Pure matching rules for supplier invoices (shared by the AI parser, the inbound
 * email endpoint and the UI). No imports, so it is safe on both client and server.
 */

export interface VendorLike { id: string; name: string; aliases?: string[] | null }
export interface AccountLike {
  id: string;
  name: string;
  number?: string | null;
  /** "category" (Parts & Materials, Fuel…) or "supplier_account" (our account with a vendor). */
  kind?: string | null;
  vendor_id?: string | null;
}

export const DEFAULT_CATEGORY = "Parts & Materials";
export const TOOLS_CATEGORY = "Tools & Equipment";
export interface ProductSkuLike { id: string; sku?: string | null }

const DROP_WORDS = new Set(["inc", "llc", "co", "corp", "ltd", "company", "the"]);

/** Lowercase, strip punctuation and legal suffixes ("Inc", "LLC", "Co"…). */
export function normalizeVendorName(value: string | null | undefined): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((t) => t && !DROP_WORDS.has(t))
    .join(" ");
}

function containsName(haystack: string, needle: string): boolean {
  if (!needle) return false;
  // Short names ("IDN") must match a whole word; longer ones may appear anywhere ("amarr").
  if (needle.length >= 4) return haystack.includes(needle);
  return ` ${haystack} `.includes(` ${needle} `);
}

/**
 * Finds the saved vendor for a name printed on an invoice:
 * exact match on the name or any alias first, then "contains the vendor name".
 * Returns null when nothing matches (only then should a vendor be created).
 */
export function matchVendor<T extends VendorLike>(vendors: T[], printedName: string | null | undefined): T | null {
  const n = normalizeVendorName(printedName);
  if (!n) return null;
  const exact = vendors.find(
    (v) => normalizeVendorName(v.name) === n || (v.aliases ?? []).some((a) => normalizeVendorName(a) === n),
  );
  if (exact) return exact;
  let best: T | null = null;
  let bestLen = 0;
  for (const v of vendors) {
    const vn = normalizeVendorName(v.name);
    if (vn.length > bestLen && containsName(n, vn)) {
      best = v;
      bestLen = vn.length;
    }
  }
  return best;
}

/** Trim, drop "#"/spaces, ignore case and leading zeros. */
export function normalizeAccountNumber(value: string | number | null | undefined): string {
  return String(value ?? "")
    .trim()
    .replace(/^#/, "")
    .replace(/\s+/g, "")
    .toUpperCase()
    .replace(/^0+(?=.)/, "");
}

/** Account number printed on the invoice wins; the name hint is only a fallback. */
export function matchAccount<T extends AccountLike>(
  accounts: T[],
  printedNumber: string | number | null | undefined,
  nameHint: string | null | undefined,
): T | null {
  const num = normalizeAccountNumber(printedNumber);
  if (num) {
    const byNumber = accounts.find((a) => a.number && normalizeAccountNumber(a.number) === num);
    if (byNumber) return byNumber;
  }
  const hint = String(nameHint ?? "").toLowerCase().trim();
  if (!hint) return null;
  return (
    accounts.find((a) => a.name.toLowerCase() === hint) ??
    accounts.find((a) => hint.includes(a.name.toLowerCase()) || a.name.toLowerCase().includes(hint)) ??
    null
  );
}

const isCategory = (a: AccountLike) => a.kind === "category";

/**
 * Supplier account for an invoice. Categories are never returned. The vendor's own
 * accounts are tried first, then accounts not linked to any vendor; another vendor's
 * account only matches on the printed account number.
 */
export function matchSupplierAccount<T extends AccountLike>(
  accounts: T[],
  vendorId: string | null | undefined,
  printedNumber: string | number | null | undefined,
  nameHint: string | null | undefined,
): T | null {
  const suppliers = accounts.filter((a) => !isCategory(a));
  const own = vendorId ? suppliers.filter((a) => a.vendor_id === vendorId) : [];
  const unlinked = suppliers.filter((a) => !a.vendor_id);
  const others = suppliers.filter((a) => a.vendor_id && a.vendor_id !== vendorId);
  return (
    matchAccount(own, printedNumber, nameHint) ??
    matchAccount(unlinked, printedNumber, nameHint) ??
    matchAccount(others, printedNumber, null)
  );
}

/** Category for an imported invoice: Parts & Materials unless the AI clearly read tools/equipment. */
export function pickCategory<T extends AccountLike>(accounts: T[], aiCategory: string | null | undefined): T | null {
  const categories = accounts.filter(isCategory);
  const byName = (name: string) => categories.find((a) => a.name.trim().toLowerCase() === name.toLowerCase()) ?? null;
  const fallback = byName(DEFAULT_CATEGORY);
  return aiCategory === "tools_equipment" ? (byName(TOOLS_CATEGORY) ?? fallback) : fallback;
}

/** Product whose SKU equals the line's product number (case-insensitive, trimmed). */
export function matchProductBySku<T extends ProductSkuLike>(
  products: T[],
  productNumber: string | null | undefined,
): T | null {
  const key = String(productNumber ?? "").trim().toLowerCase();
  if (!key) return null;
  return products.find((p) => String(p.sku ?? "").trim().toLowerCase() === key) ?? null;
}

/** A price change counts only when it differs by more than one cent. */
export function priceChanged(previous: number, next: number): boolean {
  return Math.abs(Number(next) - Number(previous)) > 0.01 + 1e-9;
}

export function pctChange(previous: number, next: number): number | null {
  if (!previous) return null;
  return Math.round(((next - previous) / previous) * 10000) / 100;
}

/** "Amarr - Pro Garage Doors LLC #992558" */
export function accountLabel(a: { name?: string | null; number?: string | null } | null | undefined): string {
  if (!a?.name) return "";
  return a.number ? `${a.name} #${a.number}` : a.name;
}

/** "a, b , c" -> ["a","b","c"] without blanks or duplicates. */
export function parseAliases(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(",")) {
    const t = part.trim();
    const k = t.toLowerCase();
    if (t && !seen.has(k)) { seen.add(k); out.push(t); }
  }
  return out;
}

/**
 * Order number shared by every document of one order: the longest run of digits
 * (leading zeros dropped), used only when it has 5+ digits.
 * "11674557", "11674557 SO" and "11674557-00" all give "11674557".
 */
export function orderKey(invoiceNumber: string | null | undefined): string | null {
  let best = "";
  for (const run of String(invoiceNumber ?? "").match(/\d+/g) ?? []) {
    const digits = run.replace(/^0+/, "");
    if (digits.length > best.length) best = digits;
  }
  return best.length >= 5 ? best : null;
}

export interface OrderLike {
  id: string;
  vendor_id?: string | null;
  invoice_number?: string | null;
  total?: number | string | null;
  invoice_date?: string | null;
}

/**
 * Another expense for the same order: same vendor and same order number; without an
 * order number, same vendor + same non-zero total + same invoice date. Never crosses vendors.
 */
export function findDuplicateOrder<T extends OrderLike>(doc: OrderLike, others: T[]): T | null {
  if (!doc.vendor_id) return null;
  const key = orderKey(doc.invoice_number);
  const total = Number(doc.total);
  for (const o of others) {
    if (o.id === doc.id || o.vendor_id !== doc.vendor_id) continue;
    if (key) {
      if (orderKey(o.invoice_number) === key) return o;
      continue;
    }
    if (
      Number.isFinite(total) && total !== 0 && doc.invoice_date &&
      o.invoice_date === doc.invoice_date && Math.abs(Number(o.total) - total) < 0.005
    ) return o;
  }
  return null;
}

export interface SwapLine {
  description?: string | null;
  product_number?: string | null;
  quantity?: number | null;
  unit_price?: number | null;
  line_total?: number | null;
}

const SWAP_WORDS = new Set(["return", "returned", "bad", "defective", "warranty", "replacement", "swap", "rma"]);

function swapDescriptionKey(value: string | null | undefined): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((t) => t && !SWAP_WORDS.has(t))
    .join(" ");
}

function signedQuantity(l: SwapLine): number {
  const q = Number(l.quantity ?? 1);
  return q > 0 && (Number(l.line_total) < 0 || Number(l.unit_price) < 0) ? -q : q;
}

function sameSwapProduct(a: SwapLine, b: SwapLine): boolean {
  const pa = String(a.product_number ?? "").trim().toLowerCase();
  const pb = String(b.product_number ?? "").trim().toLowerCase();
  if (pa && pb) return pa === pb;
  const da = swapDescriptionKey(a.description);
  return da !== "" && da === swapDescriptionKey(b.description);
}

/**
 * A warranty swap prints the same product twice: once returned (negative quantity) and
 * once shipped (same positive quantity). Both become ONE $0 line, so it counts as one
 * item received and never as a price.
 */
export function collapseSwaps<T extends SwapLine>(lines: T[]): T[] {
  const out: (T | null)[] = [...lines];
  for (let i = 0; i < out.length; i++) {
    const neg = out[i];
    if (!neg || !(signedQuantity(neg) < 0)) continue;
    const j = out.findIndex(
      (o, k) => k !== i && !!o && signedQuantity(o) === -signedQuantity(neg) && sameSwapProduct(neg, o),
    );
    const pos = j >= 0 ? out[j] : null;
    if (!pos) continue;
    const item =
      String(pos.description ?? "").trim() || String(neg.description ?? "").trim() ||
      String(pos.product_number ?? "").trim() || "Item";
    const caseNo = `${neg.description ?? ""} ${pos.description ?? ""}`.match(
      /\bcase\s*(?:no\.?|number)?\s*[#:]*\s*((?=[a-z0-9-]*\d)[a-z0-9-]{3,})/i,
    )?.[1];
    const merged = {
      ...pos,
      product_number: pos.product_number || neg.product_number || null,
      quantity: 1,
      unit_price: 0,
      line_total: 0,
      description: `${item} — warranty swap (returned defective${caseNo ? `, case #${caseNo}` : ""})`,
    } as T;
    out[Math.min(i, j)] = merged;
    out[Math.max(i, j)] = null;
  }
  return out.filter((l): l is T => l !== null);
}
