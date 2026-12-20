import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { doubleTap, openRowEditor, DOUBLE_TAP_ROW } from "@/lib/doubleTap";
import {
  categoryLabel, createProductCategory, deleteProductCategory, loadProductCategories, loadProducts,
  updateProductCategory, type ProductCategory,
} from "@/lib/products";

interface Props {
  onChanged?: () => void;
}

/** Manage product categories and sub-categories on their own page. */
export function CategoriesPanel({ onChanged }: Props) {
  const [cats, setCats] = useState<ProductCategory[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [newCat, setNewCat] = useState({ business: "", name: "", parent_id: "__none__" });
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  async function refresh() {
    setLoading(true);
    try {
      const [c, p] = await Promise.all([loadProductCategories(), loadProducts()]);
      setCats(c);
      const map: Record<string, number> = {};
      for (const prod of p) if (prod.category_id) map[prod.category_id] = (map[prod.category_id] ?? 0) + 1;
      setCounts(map);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  const topCats = useMemo(() => cats.filter((c) => !c.parent_id), [cats]);
  const subsOf = (id: string) => cats.filter((c) => c.parent_id === id);

  async function addCategory() {
    const name = newCat.name.trim();
    if (!name) { toast.error("Category name is required."); return; }
    const parent = newCat.parent_id !== "__none__" ? cats.find((c) => c.id === newCat.parent_id) : null;
    const business = (newCat.business.trim() || parent?.business || "General").trim();
    try {
      await createProductCategory({ business, name, parent_id: parent?.id ?? null });
      setNewCat({ business: "", name: "", parent_id: "__none__" });
      toast.success(parent ? "Sub-category added" : "Category added");
      await refresh();
      onChanged?.();
    } catch (e: any) {
      toast.error(e?.message || "Failed to add category");
    }
  }

  async function saveRename(id: string) {
    const name = renameValue.trim();
    if (!name) { toast.error("Category name is required."); return; }
    try {
      await updateProductCategory(id, { name });
      setRenamingId(null);
      await refresh();
      onChanged?.();
    } catch (e: any) {
      toast.error(e?.message || "Failed to rename category");
    }
  }

  async function removeCategory(c: ProductCategory) {
    if (!confirm(`Delete "${c.name}"? Products in it will become uncategorized.`)) return;
    try {
      await deleteProductCategory(c.id);
      await refresh();
      onChanged?.();
    } catch (e: any) {
      toast.error(e?.message || "Failed to delete category");
    }
  }

  function row(c: ProductCategory, isSub: boolean) {
    const count = counts[c.id] ?? 0;
    return (
      <div key={c.id} {...doubleTap(openRowEditor)} className={`${DOUBLE_TAP_ROW} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2 ${isSub ? "pl-8 text-sm" : "font-medium"}`}>
        {renamingId === c.id ? (
          <Input
            autoFocus
            aria-label="Category name"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") saveRename(c.id); if (e.key === "Escape") setRenamingId(null); }}
            className="h-8"
          />
        ) : (
          <div className="min-w-0">
            <span className="truncate">{isSub ? `↳ ${c.name}` : categoryLabel(c)}</span>
            <span className="ml-2 text-xs font-normal text-muted-foreground">{count} {count === 1 ? "product" : "products"}</span>
          </div>
        )}
        <div className="flex shrink-0 items-center gap-1">
          {renamingId === c.id ? (
            <>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Save name" onClick={() => saveRename(c.id)}><Check className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Cancel rename" onClick={() => setRenamingId(null)}><X className="h-4 w-4" /></Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Rename ${c.name}`} data-row-edit onClick={() => { setRenamingId(c.id); setRenameValue(c.name); }}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Delete ${c.name}`} onClick={() => removeCategory(c)}>
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </Button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Categories &amp; sub-categories</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-md border bg-muted/30 p-3 space-y-2">
          <Label className="text-xs">Add a category</Label>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2">
            <Input placeholder="Category name" value={newCat.name} onChange={(e) => setNewCat((p) => ({ ...p, name: e.target.value }))} />
            <Select value={newCat.parent_id} onValueChange={(v) => setNewCat((p) => ({ ...p, parent_id: v }))}>
              <SelectTrigger><SelectValue placeholder="Top-level category" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Top-level category</SelectItem>
                {topCats.map((c) => <SelectItem key={c.id} value={c.id}>Sub-category of {categoryLabel(c)}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input
              placeholder="Group / trade (optional)"
              value={newCat.business}
              disabled={newCat.parent_id !== "__none__"}
              onChange={(e) => setNewCat((p) => ({ ...p, business: e.target.value }))}
            />
            <Button onClick={addCategory}><Plus className="h-4 w-4 mr-1" /> Add</Button>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Loading categories…</p>
        ) : topCats.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No categories yet. Add your first one above.</p>
        ) : (
          <div className="rounded-md border divide-y">
            {topCats.map((c) => (
              <div key={c.id} className="divide-y">
                {row(c, false)}
                {subsOf(c.id).map((s) => row(s, true))}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
