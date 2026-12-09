import { supabase } from "@/integrations/supabase/client";

export type ProductCategory = {
  id: string;
  business: string;
  name: string;
  parent_id: string | null;
  sort_order: number;
};

export type Product = {
  id: string;
  category_id: string | null;
  name: string;
  sku: string | null;
  description: string | null;
  unit_price: number;
  unit: string | null;
  photo_path: string | null;
  active: boolean;
  sort_order: number;
};

export async function loadProductCategories(): Promise<ProductCategory[]> {
  const { data } = await (supabase as any)
    .from("product_categories")
    .select("id,business,name,parent_id,sort_order")
    .order("sort_order")
    .order("business")
    .order("name");
  return (data as ProductCategory[]) || [];
}

export async function loadProducts(): Promise<Product[]> {
  const { data } = await (supabase as any)
    .from("products")
    .select("id,category_id,name,sku,description,unit_price,unit,photo_path,active,sort_order")
    .order("sort_order")
    .order("name");
  return (data as Product[]) || [];
}

export function categoryLabel(c: ProductCategory | undefined | null, all?: ProductCategory[]): string {
  if (!c) return "Uncategorized";
  if (c.parent_id && all) {
    const parent = all.find((x) => x.id === c.parent_id);
    if (parent) return `${parent.business ? `${parent.business} · ` : ""}${parent.name} / ${c.name}`;
  }
  return c.business ? `${c.business} · ${c.name}` : c.name;
}

export async function createProduct(p: {
  name: string;
  sku?: string | null;
  description?: string | null;
  unit_price: number;
  unit?: string | null;
  category_id?: string | null;
  photo_path?: string | null;
  active?: boolean;
}): Promise<Product | null> {
  const { data, error } = await (supabase as any)
    .from("products")
    .insert({
      name: p.name,
      sku: p.sku?.trim() || null,
      description: p.description ?? null,
      unit_price: p.unit_price,
      unit: p.unit ?? null,
      category_id: p.category_id ?? null,
      photo_path: p.photo_path ?? null,
      active: p.active ?? true,
    })
    .select()
    .single();
  if (error) throw error;
  return (data as Product) || null;
}

export async function updateProduct(
  id: string,
  patch: Partial<Pick<Product, "name" | "sku" | "description" | "unit_price" | "unit" | "category_id" | "photo_path" | "active">>,
): Promise<Product | null> {
  const { data, error } = await (supabase as any)
    .from("products")
    .update(patch)
    .eq("id", id)
    .select("id,category_id,name,sku,description,unit_price,unit,photo_path,active,sort_order")
    .single();
  if (error) throw error;
  return (data as Product) || null;
}

export async function deleteProduct(id: string): Promise<void> {
  const { error } = await (supabase as any).from("products").delete().eq("id", id);
  if (error) throw error;
}

export async function createProductCategory(c: {
  business: string;
  name: string;
  parent_id?: string | null;
}): Promise<ProductCategory | null> {
  const { data, error } = await (supabase as any)
    .from("product_categories")
    .insert({ business: c.business, name: c.name, parent_id: c.parent_id ?? null })
    .select("id,business,name,parent_id,sort_order")
    .single();
  if (error) throw error;
  return (data as ProductCategory) || null;
}

export async function updateProductCategory(id: string, patch: { name: string }): Promise<void> {
  const { error } = await (supabase as any).from("product_categories").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deleteProductCategory(id: string): Promise<void> {
  const { error } = await (supabase as any).from("product_categories").delete().eq("id", id);
  if (error) throw error;
}

export async function getProductPhotoUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from("product-photos").createSignedUrl(path, 3600);
  return data?.signedUrl || null;
}

/** Match a line-item description or SKU against saved catalog products. */
export function findMatchingProduct(description: string, products: Product[]): Product | null {
  const q = description.trim().toLowerCase();
  if (!q) return null;
  // Exact SKU or exact name match first
  const exact = products.find(
    (p) => (p.sku && p.sku.trim().toLowerCase() === q) || p.name.trim().toLowerCase() === q,
  );
  if (exact) return exact;
  // Substring or token overlap match
  const tokens = q.split(/\s+/).filter((t) => t.length >= 3);
  let best: Product | null = null;
  let bestScore = 0;
  for (const p of products) {
    const name = p.name.trim().toLowerCase();
    const sku = (p.sku || "").trim().toLowerCase();
    if (sku && q.includes(sku)) return p;
    if (name.includes(q) || q.includes(name)) {
      const score = Math.min(name.length, q.length) / Math.max(name.length, q.length);
      if (score > bestScore && score >= 0.45) {
        bestScore = score;
        best = p;
      }
      continue;
    }
    if (tokens.length > 0) {
      const hits = tokens.filter((t) => name.includes(t)).length;
      const score = hits / Math.max(tokens.length, name.split(/\s+/).length);
      if (score > bestScore && score >= 0.5) {
        bestScore = score;
        best = p;
      }
    }
  }
  return best;
}
