/**
 * Pure matching rules for supplier invoices (shared by the AI parser, the inbound
 * email endpoint and the UI). No imports, so it is safe on both client and server.
 */

export interface VendorLike { id: string; name: string; aliases?: string[] | null }
export interface AccountLike { id: string; name: string; number?: string | null }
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
