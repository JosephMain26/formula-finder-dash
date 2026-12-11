import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { GitMerge, Plus, Trash2, X } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { mergeVendor } from "@/lib/expenses";
import { parseAliases } from "@/lib/expenseMatch";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

type Row = Record<string, any>;

/** Manage vendors and spending categories (chart of accounts) — same flow as Invoice Genie. */
export function VendorsAccountsDialog({
  open,
  onOpenChange,
  onChanged,
  initialTab = "vendors",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onChanged?: () => void;
  initialTab?: "vendors" | "accounts";
}) {
  const [tab, setTab] = useState<string>(initialTab);
  const [vendors, setVendors] = useState<Row[]>([]);
  const [accounts, setAccounts] = useState<Row[]>([]);
  const [editing, setEditing] = useState<{ table: "vendors" | "expense_accounts"; row: Row } | null>(null);
  const [saving, setSaving] = useState(false);
  const [mergeInto, setMergeInto] = useState("");

  useEffect(() => { if (open) setTab(initialTab); }, [open, initialTab]);

  async function refresh() {
    const [v, a] = await Promise.all([
      supabase.from("vendors").select("*").order("name"),
      supabase.from("expense_accounts").select("*").order("name"),
    ]);
    setVendors(v.data ?? []);
    setAccounts(a.data ?? []);
    onChanged?.();
  }

  useEffect(() => { if (open) refresh(); }, [open]);

  async function save() {
    if (!editing) return;
    const { table, row } = editing;
    if (!String(row.name || "").trim()) return toast.error("Name is required");
    setSaving(true);
    try {
      const patch: Row = { name: row.name.trim(), notes: row.notes || null };
      if (table === "vendors") {
        patch.tax_id = row.tax_id || null;
        patch.phone = row.phone || null;
        patch.email = row.email || null;
        patch.aliases = parseAliases(String(row.aliasesText ?? (row.aliases ?? []).join(", ")));
      } else {
        const supplier = row.kind !== "category";
        patch.kind = supplier ? "supplier_account" : "category";
        patch.number = supplier ? row.number || null : null;
        patch.vendor_id = supplier ? row.vendor_id || null : null;
      }
      if (row.id) {
        const { error } = await (supabase.from(table) as any).update(patch).eq("id", row.id);
        if (error) throw error;
      } else {
        const { data: u } = await supabase.auth.getUser();
        const { error } = await (supabase.from(table) as any).insert({ ...patch, created_by: u?.user?.id ?? null });
        if (error) throw error;
      }
      toast.success("Saved");
      setEditing(null);
      await refresh();
    } catch (e: any) {
      toast.error(e?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function remove(table: "vendors" | "expense_accounts", id: string) {
    if (!confirm("Delete this entry?")) return;
    const { error } = await (supabase.from(table) as any).delete().eq("id", id);
    if (error) return toast.error(error.message);
    await refresh();
  }

  async function merge() {
    if (!editing?.row?.id || !mergeInto) return;
    const target = vendors.find((v) => v.id === mergeInto);
    if (!target) return;
    if (!confirm(`Move every expense from "${editing.row.name}" to "${target.name}" and delete "${editing.row.name}"?`)) return;
    setSaving(true);
    try {
      await mergeVendor(editing.row as any, target as any);
      toast.success(`Merged into ${target.name}`);
      setEditing(null);
      setMergeInto("");
      await refresh();
    } catch (e: any) {
      toast.error(e?.message || "Merge failed");
    } finally {
      setSaving(false);
    }
  }

  const form = editing?.row;
  const isVendor = editing?.table === "vendors";
  const isCategory = !isVendor && form?.kind === "category";
  const categories = accounts.filter((a) => a.kind === "category");
  const supplierAccounts = accounts.filter((a) => a.kind !== "category");
  /** Supplier accounts grouped under their vendor; accounts without a vendor come last. */
  const accountGroups = [
    ...vendors.map((v) => ({ vendor: v as Row | null, rows: supplierAccounts.filter((a) => a.vendor_id === v.id) })),
    { vendor: null as Row | null, rows: supplierAccounts.filter((a) => !a.vendor_id || !vendors.some((v) => v.id === a.vendor_id)) },
  ].filter((g) => g.vendor || g.rows.length);
  const newAccount = (vendorId: string | null) =>
    setEditing({ table: "expense_accounts", row: { kind: "supplier_account", vendor_id: vendorId } });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[calc(100vw-2rem)] max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Vendors, categories &amp; supplier accounts</DialogTitle></DialogHeader>

        {editing ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">{form?.id ? "Edit" : "New"} {isVendor ? "vendor" : isCategory ? "category" : "supplier account"}</p>
              <Button variant="ghost" size="icon" onClick={() => setEditing(null)}><X className="h-4 w-4" /></Button>
            </div>
            <div className="space-y-1.5"><Label>Name</Label>
              <Input value={form?.name ?? ""} onChange={(e) => setEditing({ ...editing, row: { ...form, name: e.target.value } })} />
            </div>
            {isVendor ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5"><Label>Tax ID</Label>
                  <Input value={form?.tax_id ?? ""} onChange={(e) => setEditing({ ...editing, row: { ...form, tax_id: e.target.value } })} /></div>
                <div className="space-y-1.5"><Label>Phone</Label>
                  <Input value={form?.phone ?? ""} onChange={(e) => setEditing({ ...editing, row: { ...form, phone: e.target.value } })} /></div>
                <div className="space-y-1.5"><Label>Email</Label>
                  <Input value={form?.email ?? ""} onChange={(e) => setEditing({ ...editing, row: { ...form, email: e.target.value } })} /></div>
              </div>
            ) : isCategory ? null : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label>Vendor</Label>
                  <Select value={form?.vendor_id ?? ""} onValueChange={(v) => setEditing({ ...editing, row: { ...form, vendor_id: v } })}>
                    <SelectTrigger aria-label="Vendor"><SelectValue placeholder="Choose a vendor" /></SelectTrigger>
                    <SelectContent>
                      {vendors.map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5"><Label>Account number</Label>
                  <Input value={form?.number ?? ""} onChange={(e) => setEditing({ ...editing, row: { ...form, number: e.target.value } })} /></div>
              </div>
            )}
            {isVendor && (
              <div className="space-y-1.5"><Label>Aliases</Label>
                <Input
                  placeholder="Other spellings, comma separated"
                  value={form?.aliasesText ?? (form?.aliases ?? []).join(", ")}
                  onChange={(e) => setEditing({ ...editing, row: { ...form, aliasesText: e.target.value } })}
                />
                <p className="text-[11px] text-muted-foreground">Invoices printed with any of these names are filed under this vendor.</p>
              </div>
            )}
            <div className="space-y-1.5"><Label>Notes</Label>
              <Textarea rows={2} value={form?.notes ?? ""} onChange={(e) => setEditing({ ...editing, row: { ...form, notes: e.target.value } })} /></div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button onClick={save} disabled={saving}>Save</Button>
            </div>
            {isVendor && form?.id && vendors.length > 1 && (
              <div className="space-y-1.5 border-t pt-3">
                <Label>Merge into…</Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Select value={mergeInto} onValueChange={setMergeInto}>
                    <SelectTrigger className="sm:flex-1" aria-label="Merge into vendor"><SelectValue placeholder="Choose the vendor to keep" /></SelectTrigger>
                    <SelectContent>
                      {vendors.filter((v) => v.id !== form.id).map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Button variant="outline" onClick={merge} disabled={saving || !mergeInto}><GitMerge className="h-4 w-4 mr-1" /> Merge</Button>
                </div>
                <p className="text-[11px] text-muted-foreground">Moves this vendor's expenses to the other one, keeps this name as an alias there, and deletes this vendor.</p>
              </div>
            )}
          </div>
        ) : (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="vendors">Vendors</TabsTrigger>
              <TabsTrigger value="accounts">Categories &amp; accounts</TabsTrigger>
            </TabsList>

            <TabsContent value="vendors" className="space-y-2">
              <div className="flex justify-end">
                <Button size="sm" onClick={() => setEditing({ table: "vendors", row: {} })}><Plus className="h-4 w-4 mr-1" /> New vendor</Button>
              </div>
              <div className="overflow-x-auto">
                <Table className="min-w-[520px]">
                  <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Aliases</TableHead><TableHead>Phone</TableHead><TableHead className="w-12" /></TableRow></TableHeader>
                  <TableBody>
                    {vendors.length === 0 ? (
                      <TableRow><TableCell colSpan={4} className="text-center py-6 text-muted-foreground text-sm">No vendors yet — they are auto-created when AI reads an invoice.</TableCell></TableRow>
                    ) : vendors.map((v) => (
                      <TableRow key={v.id} className="cursor-pointer" onClick={() => { setMergeInto(""); setEditing({ table: "vendors", row: v }); }}>
                        <TableCell className="font-medium">{v.name}</TableCell>
                        <TableCell className="text-muted-foreground max-w-[220px] truncate">{(v.aliases ?? []).join(", ") || "—"}</TableCell>
                        <TableCell>{v.phone || "—"}</TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <Button size="icon" variant="ghost" onClick={() => remove("vendors", v.id)}><Trash2 className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>

            <TabsContent value="accounts" className="space-y-5">
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Categories</h3>
                  <Button size="sm" onClick={() => setEditing({ table: "expense_accounts", row: { kind: "category" } })}><Plus className="h-4 w-4 mr-1" /> New category</Button>
                </div>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Notes</TableHead><TableHead className="w-12" /></TableRow></TableHeader>
                    <TableBody>
                      {categories.length === 0 ? (
                        <TableRow><TableCell colSpan={3} className="text-center py-6 text-muted-foreground text-sm">No categories yet.</TableCell></TableRow>
                      ) : categories.map((a) => (
                        <TableRow key={a.id} className="cursor-pointer" onClick={() => setEditing({ table: "expense_accounts", row: a })}>
                          <TableCell className="font-medium">{a.name}</TableCell>
                          <TableCell className="text-muted-foreground max-w-[220px] truncate">{a.notes || "—"}</TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Button size="icon" variant="ghost" aria-label={`Delete ${a.name}`} onClick={() => remove("expense_accounts", a.id)}><Trash2 className="h-4 w-4" /></Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Supplier accounts</h3>
                  <Button size="sm" onClick={() => newAccount(null)}><Plus className="h-4 w-4 mr-1" /> New account</Button>
                </div>
                {accountGroups.length === 0 && (
                  <p className="text-center py-6 text-muted-foreground text-sm">No supplier accounts yet.</p>
                )}
                {accountGroups.map((g) => (
                  <div key={g.vendor?.id ?? "none"} className="rounded-md border">
                    <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-1.5">
                      <span className="min-w-0 truncate text-sm font-medium">{g.vendor?.name ?? "No vendor"}</span>
                      {g.vendor && (
                        <Button size="sm" variant="ghost" className="h-7 shrink-0" onClick={() => newAccount(g.vendor?.id ?? null)}>
                          <Plus className="h-3.5 w-3.5 mr-1" /> Add account
                        </Button>
                      )}
                    </div>
                    {g.rows.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-muted-foreground">No accounts with this vendor.</p>
                    ) : g.rows.map((a) => (
                      <div key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-3 py-1.5 text-sm cursor-pointer hover:bg-muted/30"
                        onClick={() => setEditing({ table: "expense_accounts", row: a })}>
                        <span className="min-w-0 truncate">{a.name}</span>
                        <span className="text-muted-foreground">{a.number ? `#${a.number}` : "—"}</span>
                        <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Delete ${a.name}`}
                          onClick={(e) => { e.stopPropagation(); remove("expense_accounts", a.id); }}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    ))}
                  </div>
                ))}
              </section>
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
