import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Search, Package, FolderTree, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { compressImage } from "@/lib/compressImage";
import { money } from "@/lib/billing";
import { useAuth } from "@/lib/auth-context";
import { formatLocalDate } from "@/lib/utils";
import {
  categoryLabel, createProduct, createProductCategory, deleteProduct, deleteProductCategory,
  getProductPhotoUrl, loadProductCategories, loadProducts, updateProduct,
  type Product, type ProductCategory,
} from "@/lib/products";

interface Props {
  onCatalogChanged?: () => void;
}

type ProductCost = {
  product_id: string | null;
  account_id: string | null;
  account_name: string | null;
  vendor_name: string | null;
  last_cost: number | null;
  low_cost: number | null;
  high_cost: number | null;
  times_bought: number | null;
  last_purchase_date: string | null;
};

export function ProductsPanel({ onCatalogChanged }: Props) {
  const { isAdmin, isManager } = useAuth();
  const canViewCosts = isAdmin || isManager;
  const [cats, setCats] = useState<ProductCategory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [costs, setCosts] = useState<ProductCost[]>([]);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");

  // Sliding card (Sheet) state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({ name: "", sku: "", unit_price: "", unit: "", description: "", category_id: "__none__", photo_path: "" as string | null });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Category dialog
  const [catDialogOpen, setCatDialogOpen] = useState(false);
  const [newCat, setNewCat] = useState({ business: "", name: "", parent_id: "__none__" });

  async function refresh() {
    setLoading(true);
    try {
      const costRequest = canViewCosts
        ? (supabase as any)
            .from("product_cost_by_account")
            .select("product_id,account_id,account_name,vendor_name,last_cost,low_cost,high_cost,times_bought,last_purchase_date")
        : Promise.resolve({ data: [], error: null });
      const [c, p, costResult] = await Promise.all([loadProductCategories(), loadProducts(), costRequest]);
      setCats(c);
      setProducts(p);
      setCosts(canViewCosts && !costResult.error ? (costResult.data as ProductCost[]) : []);
      if (costResult.error) toast.error("Could not load purchase costs");
      onCatalogChanged?.();
      const withPhotos = p.filter((x) => x.photo_path);
      if (withPhotos.length) {
        const entries = await Promise.all(
          withPhotos.map(async (x) => [x.id, (await getProductPhotoUrl(x.photo_path)) || ""] as const),
        );
        setPhotoUrls(Object.fromEntries(entries.filter(([, u]) => !!u)));
      } else {
        setPhotoUrls({});
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [canViewCosts]);

  const topCats = useMemo(() => cats.filter((c) => !c.parent_id), [cats]);
  const costsByProduct = useMemo(() => {
    const map: Record<string, ProductCost[]> = {};
    for (const row of costs) {
      if (row.product_id) (map[row.product_id] ||= []).push(row);
    }
    return map;
  }, [costs]);
  const subCatsByParent = useMemo(() => {
    const map: Record<string, ProductCategory[]> = {};
    for (const c of cats) {
      if (c.parent_id) (map[c.parent_id] ||= []).push(c);
    }
    return map;
  }, [cats]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const allowedCatIds = new Set<string>();
    if (catFilter !== "all") {
      allowedCatIds.add(catFilter);
      for (const sub of subCatsByParent[catFilter] || []) allowedCatIds.add(sub.id);
    }
    return products.filter((p) => {
      if (catFilter !== "all" && (!p.category_id || !allowedCatIds.has(p.category_id))) return false;
      if (!q) return true;
      return [p.name, p.sku, p.description].some((v) => (v || "").toLowerCase().includes(q));
    });
  }, [products, search, catFilter, subCatsByParent]);

  function openNew() {
    setEditing(null);
    setForm({ name: "", sku: "", unit_price: "", unit: "", description: "", category_id: catFilter !== "all" ? catFilter : "__none__", photo_path: null });
    setSheetOpen(true);
  }

  function openProduct(p: Product) {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku || "",
      unit_price: String(p.unit_price ?? 0),
      unit: p.unit || "",
      description: p.description || "",
      category_id: p.category_id || "__none__",
      photo_path: p.photo_path || null,
    });
    setSheetOpen(true);
  }

  async function handlePhotoUpload(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast.error("Please select an image file."); return; }
    setUploading(true);
    try {
      const compressed = await compressImage(file, 180);
      const { data: user } = await supabase.auth.getUser();
      const uid = user?.user?.id || "anon";
      const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error } = await supabase.storage.from("product-photos").upload(path, compressed, { contentType: "image/jpeg" });
      if (error) throw error;
      const url = await getProductPhotoUrl(path);
      setForm((prev) => ({ ...prev, photo_path: path }));
      if (url && editing) setPhotoUrls((prev) => ({ ...prev, [editing.id]: url }));
      if (url && !editing) setPhotoUrls((prev) => ({ ...prev, __new__: url }));
      toast.success("Photo uploaded");
    } catch (e: any) {
      toast.error(e?.message || "Photo upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function saveProduct() {
    const name = form.name.trim();
    if (!name) { toast.error("Product name is required."); return; }
    const price = Number(form.unit_price || 0);
    if (!Number.isFinite(price) || price < 0) { toast.error("Enter a valid price."); return; }
    setSaving(true);
    try {
      const payload = {
        name,
        sku: form.sku.trim() || null,
        unit_price: price,
        unit: form.unit.trim() || null,
        description: form.description.trim() || null,
        category_id: form.category_id === "__none__" ? null : form.category_id,
        photo_path: form.photo_path || null,
      };
      if (editing) {
        await updateProduct(editing.id, payload);
        toast.success("Product updated");
      } else {
        await createProduct(payload);
        toast.success("Product added");
      }
      setSheetOpen(false);
      refresh();
    } catch (e: any) {
      toast.error(e?.message || "Failed to save product");
    } finally {
      setSaving(false);
    }
  }

  async function removeProduct(p: Product) {
    if (!confirm(`Delete "${p.name}"?`)) return;
    try {
      await deleteProduct(p.id);
      toast.success("Product deleted");
      setSheetOpen(false);
      refresh();
    } catch (e: any) {
      toast.error(e?.message || "Failed to delete");
    }
  }

  async function addCategory() {
    const name = newCat.name.trim();
    if (!name) { toast.error("Category name is required."); return; }
    const parent = newCat.parent_id !== "__none__" ? cats.find((c) => c.id === newCat.parent_id) : null;
    const business = (newCat.business.trim() || parent?.business || "General").trim();
    try {
      await createProductCategory({ business, name, parent_id: parent?.id ?? null });
      setNewCat({ business: "", name: "", parent_id: "__none__" });
      toast.success(parent ? "Sub-category added" : "Category added");
      refresh();
    } catch (e: any) {
      toast.error(e?.message || "Failed to add category");
    }
  }

  async function removeCategory(id: string) {
    if (!confirm("Delete this category? Products in it will become uncategorized.")) return;
    try {
      await deleteProductCategory(id);
      if (catFilter === id) setCatFilter("all");
      refresh();
    } catch (e: any) {
      toast.error(e?.message || "Failed to delete category");
    }
  }

  const activePhotoUrl = form.photo_path ? photoUrls[editing ? editing.id : "__new__"] || null : null;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-base">Products &amp; Services ({filtered.length})</CardTitle>
        <div className="flex items-center gap-2">
          <Dialog open={catDialogOpen} onOpenChange={setCatDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm"><FolderTree className="h-4 w-4 mr-1" /> Categories</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
              <DialogHeader><DialogTitle>Categories &amp; Sub-categories</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input placeholder="Group / Trade (e.g. Garage)" value={newCat.business} onChange={(e) => setNewCat((p) => ({ ...p, business: e.target.value }))} />
                  <Input placeholder="Category name" value={newCat.name} onChange={(e) => setNewCat((p) => ({ ...p, name: e.target.value }))} />
                </div>
                <div className="flex gap-2">
                  <Select value={newCat.parent_id} onValueChange={(v) => setNewCat((p) => ({ ...p, parent_id: v }))}>
                    <SelectTrigger className="flex-1"><SelectValue placeholder="Top-level category" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Top-level category</SelectItem>
                      {topCats.map((c) => <SelectItem key={c.id} value={c.id}>Sub-category of {categoryLabel(c)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Button size="sm" onClick={addCategory}><Plus className="h-4 w-4 mr-1" /> Add</Button>
                </div>
                <div className="divide-y rounded-md border">
                  {topCats.length === 0 && <p className="p-3 text-xs text-muted-foreground">No categories yet.</p>}
                  {topCats.map((c) => (
                    <div key={c.id} className="p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-sm font-medium">
                        <span>{categoryLabel(c)}</span>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeCategory(c.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                      {(subCatsByParent[c.id] || []).map((sub) => (
                        <div key={sub.id} className="flex items-center justify-between pl-4 text-xs text-muted-foreground">
                          <span>↳ {sub.name}</span>
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => removeCategory(sub.id)}>
                            <Trash2 className="h-3 w-3 text-destructive" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </DialogContent>
          </Dialog>
          <Button size="sm" onClick={openNew}><Plus className="h-4 w-4 mr-1" /> Add product</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="h-4 w-4 text-muted-foreground absolute left-2.5 top-2.5" />
            <Input className="pl-8" placeholder="Search name, SKU #, or description…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={catFilter} onValueChange={setCatFilter}>
            <SelectTrigger className="sm:w-60"><SelectValue placeholder="All categories" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {topCats.map((c) => (
                <div key={c.id}>
                  <SelectItem value={c.id}>{categoryLabel(c)}</SelectItem>
                  {(subCatsByParent[c.id] || []).map((sub) => (
                    <SelectItem key={sub.id} value={sub.id}>↳ {c.name} / {sub.name}</SelectItem>
                  ))}
                </div>
              ))}
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground py-8 text-center">Loading products…</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground py-8 text-center">No matching products. Click "Add product" to create one.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map((p) => {
              const cat = cats.find((c) => c.id === p.category_id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => openProduct(p)}
                  className="flex items-start gap-3 rounded-lg border bg-card p-3 text-left hover:border-primary/50 hover:bg-accent/30 transition-colors"
                >
                  <div className="h-14 w-14 shrink-0 rounded-md border bg-muted flex items-center justify-center overflow-hidden">
                    {photoUrls[p.id] ? (
                      <img src={photoUrls[p.id]} alt={p.name} className="h-full w-full object-cover" />
                    ) : (
                      <Package className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-sm leading-tight truncate">{p.name}</span>
                      <span className="text-sm font-semibold shrink-0">{money(p.unit_price)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {p.sku && <Badge variant="secondary" className="text-[10px] px-1.5 py-0">SKU {p.sku}</Badge>}
                      {p.unit && <span className="text-[11px] text-muted-foreground">/ {p.unit}</span>}
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{categoryLabel(cat, cats)}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </CardContent>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{editing ? "Edit product" : "New product"}</SheetTitle>
          </SheetHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-xs">Item photo</Label>
              <div className="flex items-center gap-3">
                <div className="h-20 w-20 rounded-md border bg-muted flex items-center justify-center overflow-hidden shrink-0">
                  {activePhotoUrl ? (
                    <img src={activePhotoUrl} alt="Item" className="h-full w-full object-cover" />
                  ) : (
                    <Package className="h-6 w-6 text-muted-foreground" />
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-accent">
                    <Upload className="h-3.5 w-3.5" />
                    {uploading ? "Uploading…" : form.photo_path ? "Change photo" : "Upload photo"}
                    <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={(e) => handlePhotoUpload(e.target.files?.[0])} />
                  </label>
                  {form.photo_path && (
                    <Button type="button" variant="ghost" size="sm" className="h-7 justify-start px-2 text-xs text-destructive" onClick={() => setForm((p) => ({ ...p, photo_path: null }))}>
                      <X className="h-3.5 w-3.5 mr-1" /> Remove photo
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <Label className="text-xs">Name *</Label>
              <Input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Torsion Spring 207x2x24" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">SKU #</Label>
                <Input value={form.sku} onChange={(e) => setForm((p) => ({ ...p, sku: e.target.value }))} placeholder="e.g. SPR-207" />
              </div>
              <div>
                <Label className="text-xs">Unit</Label>
                <Input value={form.unit} onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))} placeholder="each, hr, pair…" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Unit price ($)</Label>
                <Input type="number" step="0.01" min="0" value={form.unit_price} onChange={(e) => setForm((p) => ({ ...p, unit_price: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs">Category</Label>
                <Select value={form.category_id} onValueChange={(v) => setForm((p) => ({ ...p, category_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Uncategorized" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Uncategorized</SelectItem>
                    {topCats.map((c) => (
                      <div key={c.id}>
                        <SelectItem value={c.id}>{categoryLabel(c)}</SelectItem>
                        {(subCatsByParent[c.id] || []).map((sub) => (
                          <SelectItem key={sub.id} value={sub.id}>↳ {c.name} / {sub.name}</SelectItem>
                        ))}
                      </div>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-xs">Description</Label>
              <Textarea rows={3} value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="Optional notes or specs…" />
            </div>

            {canViewCosts && editing && (
              <section className="space-y-2 rounded-md border p-3" aria-label="My cost by account">
                <div>
                  <Label className="text-xs">My cost (by account)</Label>
                  <p className="text-[11px] text-muted-foreground">Internal purchase history only; the unit price above remains the client price.</p>
                </div>
                {(costsByProduct[editing.id] || []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">No linked purchases yet.</p>
                ) : (
                  <div className="space-y-2">
                    {(costsByProduct[editing.id] || []).map((cost) => (
                      <div key={cost.account_id || "no-account"} className="rounded-md bg-muted/40 p-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium">{cost.account_name || "No expense account"}</p>
                            <p className="text-muted-foreground">Latest vendor: {cost.vendor_name || "—"}</p>
                          </div>
                          <p className="shrink-0 font-medium">Last {money(cost.last_cost)}</p>
                        </div>
                        <div className="mt-2 grid grid-cols-3 gap-2">
                          <div>
                            <p className="text-muted-foreground">Low–high</p>
                            <p>{money(cost.low_cost)}–{money(cost.high_cost)}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Times bought</p>
                            <p>{cost.times_bought ?? 0}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Last purchase</p>
                            <p>{formatLocalDate(cost.last_purchase_date)}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
          <SheetFooter className="flex-row justify-between gap-2">
            {editing ? (
              <Button type="button" variant="destructive" size="sm" onClick={() => removeProduct(editing)}>
                <Trash2 className="h-4 w-4 mr-1" /> Delete
              </Button>
            ) : <div />}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>Cancel</Button>
              <Button type="button" onClick={saveProduct} disabled={saving || uploading}>{saving ? "Saving…" : "Save"}</Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </Card>
  );
}