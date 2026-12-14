/** Pure helpers for the estimate/invoice product picker (search, category chips, recents, add-or-increment). */

export type SearchableProduct = { name: string; sku: string | null; description: string | null };

/** Lower-cased search words; extra spaces are ignored. */
export function searchWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/** True when every word of the query appears somewhere in the name, SKU or description (any order, any case). */
export function matchesSearch(p: SearchableProduct, query: string): boolean {
  const words = searchWords(query);
  if (!words.length) return true;
  const hay = `${p.name} ${p.sku ?? ""} ${p.description ?? ""}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

export function searchProducts<T extends SearchableProduct>(products: T[], query: string): T[] {
  return products.filter((p) => matchesSearch(p, query));
}

/** Ids a category chip covers: the category itself plus its sub-categories. Null means "All". */
export function categoryScope(
  categoryId: string | null,
  cats: { id: string; parent_id: string | null }[],
): Set<string> | null {
  if (!categoryId) return null;
  const ids = new Set<string>([categoryId]);
  for (const c of cats) if (c.parent_id === categoryId) ids.add(c.id);
  return ids;
}

/** Catalog products for the most recently used line-item names (newest first, no repeats). */
export function recentProducts<T extends { name: string }>(
  recentNames: (string | null | undefined)[],
  products: T[],
  limit = 8,
): T[] {
  const byName = new Map<string, T>();
  for (const p of products) {
    const key = p.name.trim().toLowerCase();
    if (key && !byName.has(key)) byName.set(key, p);
  }
  const out: T[] = [];
  const seen = new Set<string>();
  for (const n of recentNames) {
    const key = (n ?? "").trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const p = byName.get(key);
    if (p) out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Add a line for `name`, or add 1 to the quantity of the line that already has that name.
 * `make` builds the new line and receives its position.
 */
export function addOrIncrement<T extends { name: string; qty: number }>(
  items: T[],
  name: string,
  make: (index: number) => T,
): T[] {
  const key = name.trim().toLowerCase();
  const idx = key ? items.findIndex((i) => i.name.trim().toLowerCase() === key) : -1;
  if (idx === -1) return [...items, make(items.length)];
  return items.map((it, i) => (i === idx ? { ...it, qty: (Number(it.qty) || 0) + 1 } : it));
}
