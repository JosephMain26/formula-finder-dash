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
import { ChevronRight, ImageOff, Plus, Search, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { accountLabel } from "@/lib/expenseMatch";
import { compressImage } from "@/lib/compressImage";
import { money } from "@/lib/billing";
import { useAuth } from "@/lib/auth-context";
import { formatLocalDate } from "@/lib/utils";
import { ExpenseDialog } from "@/components/expenses/ExpenseDialog";
import { ProductPhotoThumb } from "./ProductPhotoThumb";
import {
  categoryLabel, createProduct, deleteProduct, getProductPhotoUrl, loadProductCategories, loadProducts,
  updateProduct, type Product, type ProductCategory,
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

type ProductInvoice = {
  line_id: string;
  expense_id: string;
  invoice_date: string | null;
  invoice_number: string | null;
  vendor_name: string | null;
  account_id: string | null;
  account_name: string | null;
  quantity: number | null;
  unit_price: number | null;
};

/** The most recent purchase that has a price; the product list and the edit sheet both use it. */
function latestKnownCost(rows: ProductCost[]): ProductCost | null {
  return rows.reduce<ProductCost | null>(
    (latest, cost) =>
      cost.last_cost != null && (!latest || (cost.last_purchase_date || "") > (latest.last_purchase_date || ""))
        ? cost
        : latest,
    null,
  );
}

const EMPTY_FORM = { name: "", sku: "", unit_price: "", unit: "", description: "", category_id: "__none__", photo_path: null as string | null };

export function ProductsPanel({ onCatalogChanged }: Props) {
  const { isAdmin, isManager } = useAuth();
  // Purchase costs and supplier invoices are internal: admins and managers only.
  const canViewCosts = isAdmin || isManager;
  const [cats, setCats] = useState<ProductCategory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [costs, setCosts] = useState<ProductCost[]>([]);
  const [accountNumbers, setAccountNumbers] = useState<Record<string, string>>({});
  const [cheapestPurchase, setCheapestPurchase] = useState<ProductInvoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");

  // Sliding card state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [formPhotoUrl, setFormPhotoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [invoices, setInvoices] = useState<ProductInvoice[]>([]);
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [openExpenseId, setOpenExpenseId] = useState<string | null>(null);

  async function loadCosts() {
    if (!canViewCosts) { setCosts([]); return; }
    const { data, error } = await (supabase as any)
      .from("product_cost_by_account")
      .select("product_id,account_id,account_name,vendor_name,last_cost,low_cost,high_cost,times_bought,last_purchase_date");
    if (error) { toast.error("Could not load purchase costs"); setCosts([]); return; }
    setCosts((data as ProductCost[]) || []);
    const { data: accs } = await (supabase as any).from("expense_accounts").select("id, number");
    const numbers: Record<string, string> = {};
    for (const a of (accs as any[]) || []) if (a.number) numbers[a.id] = a.number;
    setAccountNumbers(numbers);
  }

  async function refresh() {
    setLoading(true);
    try {
      const [c, p] = await Promise.all([loadProductCategories(), loadProducts(), loadCosts()]);
      setCats(c);
      setProducts(p);
      onCatalogChanged?.();
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [canViewCosts]);

  async function loadInvoices(productId: string) {
    setCheapestPurchase(null);
    if (!canViewCosts) { setInvoices([]); return; }
    setInvoicesLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from("expense_line_items")
        .select("id,quantity,unit_price,expenses!inner(id,invoice_date,invoice_number,created_at,vendors(name),expense_accounts!expenses_account_id_fkey(id,name,number))")
        .eq("product_id", productId)
        .limit(200);
      if (error) throw error;
      const rows: ProductInvoice[] = ((data as any[]) || []).map((r) => ({
        line_id: r.id,
        expense_id: r.expenses.id,
        invoice_date: r.expenses.invoice_date ?? null,
        invoice_number: r.expenses.invoice_number ?? null,
        vendor_name: r.expenses.vendors?.name ?? null,
        account_id: r.expenses.expense_accounts?.id ?? null,
        account_name: accountLabel(r.expenses.expense_accounts) || null,
        quantity: r.quantity ?? null,
        unit_price: r.unit_price ?? null,
      }));
      rows.sort((a, b) => (b.invoice_date || "").localeCompare(a.invoice_date || ""));
      // Lowest price ever paid (most recent purchase wins a tie; rows are newest first).
      let cheapest: ProductInvoice | null = null;
      for (const r of rows) {
        if (r.unit_price == null) continue;
        if (!cheapest || Number(r.unit_price) < Number(cheapest.unit_price)) cheapest = r;
      }
      setCheapestPurchase(cheapest);
      setInvoices(rows.slice(0, 10));
    } catch {
      toast.error("Could not load recent invoices");
      setInvoices([]);
    } finally {
      setInvoicesLoading(false);
    }
  }

  const topCats = useMemo(() => cats.filter((c) => !c.parent_id), [cats]);
  const subCatsByParent = useMemo(() => {
    const map: Record<string, ProductCategory[]> = {};
    for (const c of cats) {
      if (c.parent_id) (map[c.parent_id] ||= []).push(c);
    }
    return map;
  }, [cats]);

  const costsByProduct = useMemo(() => {
    const map: Record<string, ProductCost[]> = {};
    for (const row of costs) {
      if (row.product_id) (map[row.product_id] ||= []).push(row);
    }
    return map;
  }, [costs]);

  const lastPurchased = useMemo(() => {
    const map: Record<string, string> = {};
    for (const row of costs) {
      if (!row.product_id || !row.last_purchase_date) continue;
      const cur = map[row.product_id];
      if (!cur || row.last_purchase_date > cur) map[row.product_id] = row.last_purchase_date;
    }
    return map;
  }, [costs]);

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
    setForm({ ...EMPTY_FORM, category_id: catFilter !== "all" ? catFilter : "__none__" });
    setFormPhotoUrl(null);
    setInvoices([]);
    setSheetOpen(true);
  }

  function openProduct(p: Product) {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku || "",
      unit_price: Number(p.unit_price ?? 0) === 0 ? "" : String(p.unit_price),
      unit: p.unit || "",
      description: p.description || "",
      category_id: p.category_id || "__none__",
      photo_path: p.photo_path || null,
    });
    setFormPhotoUrl(null);
    if (p.photo_path) getProductPhotoUrl(p.photo_path).then(setFormPhotoUrl);
    setInvoices([]);
    loadInvoices(p.id);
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
      setForm((prev) => ({ ...prev, photo_path: path }));
      setFormPhotoUrl(await getProductPhotoUrl(path));
      toast.success("Photo uploaded — press Save to keep it");
    } catch (e: any) {
      toast.error(e?.message || "Photo upload failed");
    } finally {
      setUploading(false);
    }
  }

  function removePhoto() {
    setForm((p) => ({ ...p, photo_path: null }));
    setFormPhotoUrl(null);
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

  const editingCosts = editing ? costsByProduct[editing.id] || [] : [];
  const costAccountLabel = (cost: ProductCost) =>
    accountLabel({ name: cost.account_name, number: cost.account_id ? accountNumbers[cost.account_id] : null }) || "No expense account";
  // Lowest price ever paid, and the lowest current (last) price, across accounts.
  const cheapestCost = editingCosts.reduce<ProductCost | null>(
    (best, c) => (c.low_cost != null && (!best || Number(c.low_cost) < Number(best.low_cost)) ? c : best), null);
  const bestCurrentCost = editingCosts.reduce<ProductCost | null>(
    (best, c) => (c.last_cost != null && (!best || Number(c.last_cost) < Number(best.last_cost)) ? c : best), null);
  const latestEditingCost = canViewCosts ? latestKnownCost(editingCosts) : null;
  // Phones (below sm) show each product as a compact row; from sm up it is the table.
  const rowGrid = `grid-cols-[2.75rem_minmax(0,1fr)_1rem] ${
    canViewCosts
      ? "sm:grid-cols-[3rem_minmax(10rem,1fr)_7rem_7rem_1rem]"
      : "sm:grid-cols-[3rem_minmax(10rem,1fr)_7rem_1rem]"
  }`;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-base">Products &amp; Services ({filtered.length})</CardTitle>
        <Button size="sm" onClick={openNew}><Plus className="h-4 w-4 mr-1" /> Add product</Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="h-4 w-4 text-muted-foreground absolute left-2.5 top-2.5" />
            <Input className="pl-8" placeholder="Search name, SKU #, or description…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={catFilter} onValueChange={setCatFilter}>
            <SelectTrigger className="sm:w-60" aria-label="Filter by category"><SelectValue placeholder="All categories" /></SelectTrigger>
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
          <div className="rounded-md border divide-y">
            <div className={`hidden sm:grid items-center gap-3 bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground ${rowGrid}`}>
              <span className="col-span-2">Product</span>
              {canViewCosts && <span className="text-right">My cost</span>}
              <span className="text-right">Client&apos;s price</span>
              <span aria-hidden />
            </div>
            {filtered.map((p) => {
              const cat = cats.find((c) => c.id === p.category_id);
              const last = lastPurchased[p.id];
              const latestCost = canViewCosts ? latestKnownCost(costsByProduct[p.id] || []) : null;
              const catName = categoryLabel(cat, cats);
              const hasClientPrice = Number(p.unit_price) !== 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => openProduct(p)}
                  className={`grid w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-accent/40 transition-colors ${rowGrid}`}
                >
                  <ProductPhotoThumb path={p.photo_path} alt={p.name} className="h-11 w-11 sm:h-12 sm:w-12" />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="min-w-0 break-words text-sm font-medium line-clamp-2 sm:line-clamp-none">{p.name}</span>
                      {p.sku && <Badge variant="secondary" className="hidden shrink-0 px-1.5 py-0 text-[10px] sm:inline-flex">SKU {p.sku}</Badge>}
                    </div>
                    {/* Phones: SKU and category as plain small text, then both prices on one line. */}
                    <p className="break-words text-xs text-muted-foreground sm:hidden">
                      {[p.sku ? `SKU ${p.sku}` : null, catName].filter(Boolean).join(" · ")}
                    </p>
                    <p className="text-xs tabular-nums text-muted-foreground sm:hidden">
                      {canViewCosts && (
                        <>My cost <span className="text-foreground">{latestCost?.last_cost != null ? money(latestCost.last_cost) : "—"}</span> · </>
                      )}
                      Client&apos;s price{" "}
                      <span className="font-semibold text-foreground">{hasClientPrice ? money(p.unit_price) : "—"}</span>
                      {hasClientPrice && p.unit ? ` / ${p.unit}` : ""}
                    </p>
                    <p className="hidden text-xs text-muted-foreground truncate sm:block">{catName}</p>
                    {canViewCosts && (
                      <p className="hidden text-xs text-muted-foreground truncate sm:block">
                        {last ? `Last purchased ${formatLocalDate(last)}` : "No purchases yet"}
                      </p>
                    )}
                  </div>
                  {canViewCosts && (
                    <div className="hidden text-right tabular-nums sm:block">
                      {latestCost?.last_cost != null ? (
                        <div className="text-sm">{money(latestCost.last_cost)}</div>
                      ) : (
                        <div className="text-sm text-muted-foreground">—</div>
                      )}
                    </div>
                  )}
                  <div className="hidden text-right tabular-nums sm:block">
                    {hasClientPrice ? (
                      <div className="text-sm font-semibold">{money(p.unit_price)}</div>
                    ) : (
                      <div className="text-sm text-muted-foreground">—</div>
                    )}
                    {p.unit && <div className="text-[11px] text-muted-foreground">/ {p.unit}</div>}
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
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
              <div className="aspect-video w-full rounded-md border bg-muted flex items-center justify-center overflow-hidden">
                {formPhotoUrl ? (
                  <img src={formPhotoUrl} alt={form.name || "Product photo"} className="h-full w-full object-contain" />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-muted-foreground">
                    <ImageOff className="h-8 w-8" aria-hidden />
                    <span className="text-xs">No photo yet</span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-accent">
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? "Uploading…" : form.photo_path ? "Replace photo" : "Add photo"}
                  <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={(e) => { handlePhotoUpload(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
                {form.photo_path && (
                  <Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-xs text-destructive" onClick={removePhoto}>
                    <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete photo
                  </Button>
                )}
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
                <Label className="text-xs">Client&apos;s price ($)</Label>
                <Input type="number" step="0.01" min="0" placeholder="Not set" value={form.unit_price} onChange={(e) => setForm((p) => ({ ...p, unit_price: e.target.value }))} />
                {canViewCosts && latestEditingCost?.last_cost != null && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Your cost: {money(latestEditingCost.last_cost)} (latest, {costAccountLabel(latestEditingCost)})
                  </p>
                )}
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
                {cheapestCost && (
                  <p className="rounded-md bg-green-500/10 px-2.5 py-1.5 text-xs font-medium">
                    Cheapest: {money(cheapestCost.low_cost)} via {costAccountLabel(cheapestCost)}
                    {cheapestPurchase?.invoice_date && Number(cheapestPurchase.unit_price) === Number(cheapestCost.low_cost)
                      ? ` on ${formatLocalDate(cheapestPurchase.invoice_date)}`
                      : ""}
                  </p>
                )}
                {editingCosts.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No linked purchases yet.</p>
                ) : (
                  <div className="space-y-2">
                    {editingCosts.map((cost) => (
                      <div key={cost.account_id || "no-account"} className="rounded-md bg-muted/40 p-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium">
                              {costAccountLabel(cost)}
                              {cost === cheapestCost && <Badge className="ml-1.5 bg-green-500 text-white hover:bg-green-500">Cheapest</Badge>}
                              {cost === bestCurrentCost && cost !== cheapestCost && <Badge variant="outline" className="ml-1.5">Best current price</Badge>}
                            </div>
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

            {canViewCosts && editing && (
              <section className="space-y-2 rounded-md border p-3" aria-label="Recent invoices">
                <div>
                  <Label className="text-xs">Recent invoices</Label>
                  <p className="text-[11px] text-muted-foreground">Tap an invoice to see the scan next to its details.</p>
                </div>
                {invoicesLoading ? (
                  <p className="text-xs text-muted-foreground">Loading invoices…</p>
                ) : invoices.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No invoices with this product yet.</p>
                ) : (
                  <div className="rounded-md border divide-y">
                    {invoices.map((inv) => (
                      <button
                        key={inv.line_id}
                        type="button"
                        onClick={() => setOpenExpenseId(inv.expense_id)}
                        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-2.5 py-2 text-left text-xs hover:bg-accent/40"
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">
                            {formatLocalDate(inv.invoice_date, "No date")} · {inv.vendor_name || "Unknown vendor"}
                          </p>
                          <p className="text-muted-foreground truncate">
                            {inv.invoice_number ? `Invoice #${inv.invoice_number}` : "No invoice #"}
                            {inv.account_name ? ` · ${inv.account_name}` : ""}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-medium">{money(inv.unit_price)}</p>
                          <p className="text-muted-foreground">Qty {inv.quantity ?? "—"}</p>
                        </div>
                      </button>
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

      {canViewCosts && (
        <ExpenseDialog
          expenseId={openExpenseId}
          open={!!openExpenseId}
          onOpenChange={(v) => { if (!v) setOpenExpenseId(null); }}
          onChanged={() => { loadCosts(); if (editing) loadInvoices(editing.id); }}
        />
      )}
    </Card>
  );
}
