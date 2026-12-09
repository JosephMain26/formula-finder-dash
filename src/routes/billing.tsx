import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { ArrowLeft, Plus, Pencil, Trash2, Eye, CheckCircle2, FileUp, Share2, Package, FileText, Receipt, FolderTree } from "lucide-react";
import { MobileNav } from "@/components/MobileNav";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { DocumentEditorDialog, type SavedDocResult } from "@/components/billing/DocumentEditorDialog";
import { DocumentView } from "@/components/billing/DocumentView";
import { ProductsPanel } from "@/components/billing/ProductsPanel";
import { CategoriesPanel } from "@/components/billing/CategoriesPanel";
import { SmartCreateBox, type SmartDraftResult } from "@/components/billing/SmartCreateBox";
import { ShareDocumentDialog } from "@/components/billing/ShareDocumentDialog";
import { createProduct, loadProducts, type Product } from "@/lib/products";
import {
  approveManually, convertToInvoice, deleteDocument, loadDocumentById, loadDocuments,
  money, updateDocument, type BillingDoc, type DocKind,
} from "@/lib/billing";

export const Route = createFileRoute("/billing")({
  head: () => ({
    meta: [
      { title: "Estimates & Invoices | Job Dashboard" },
      { name: "description", content: "Create estimates, collect client signatures, and turn approved estimates into invoices." },
      { property: "og:title", content: "Estimates & Invoices" },
      { property: "og:description", content: "Create estimates, collect client signatures, and convert them into invoices." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BillingPage,
});

const STATUS_TONE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  sent: "bg-blue-500 text-white",
  approved: "bg-green-500 text-white",
  declined: "bg-red-500 text-white",
  invoiced: "bg-purple-500 text-white",
  unpaid: "bg-yellow-400 text-black",
  paid: "bg-green-500 text-white",
};

function BillingPage() {
  const { displayName } = useAuth();
  const [docs, setDocs] = useState<BillingDoc[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [clients, setClients] = useState<{ id: string; name: string; email: string | null; phone: string | null; address: string | null }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [viewDoc, setViewDoc] = useState<BillingDoc | null>(null);
  const [shareDoc, setShareDoc] = useState<BillingDoc | null>(null);

  // AI-generated draft editor state
  const [smartDraft, setSmartDraft] = useState<SmartDraftResult | null>(null);
  const [smartEditorOpen, setSmartEditorOpen] = useState(false);

  // Post-save "save new items to catalog?" prompt
  const [saveItemsPrompt, setSaveItemsPrompt] = useState<{
    items: { name: string; description: string; unit_price: number; sku: string; selected: boolean }[];
    shareAfterId: string | null;
  } | null>(null);
  const [savingCatalogItems, setSavingCatalogItems] = useState(false);

  async function refresh() {
    setLoading(true);
    try {
      const [d, p, cRes] = await Promise.all([
        loadDocuments(),
        loadProducts(),
        (supabase as any).from("clients").select("id,name,email,phone,address").order("name"),
      ]);
      setDocs(d);
      setProducts(p);
      setClients((cRes?.data as any[]) || []);
    } catch (e: any) {
      toast.error(e?.message || "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  async function handleAfterSave(res?: SavedDocResult) {
    await refresh();
    if (!res) return;
    if (res.isNew && res.unsavedItems.length > 0) {
      setSaveItemsPrompt({
        items: res.unsavedItems.map((i) => ({ ...i, sku: "", selected: true })),
        shareAfterId: res.id,
      });
      return;
    }
    if (res.isNew) {
      const created = await loadDocumentById(res.id);
      if (created) setShareDoc(created);
    }
  }

  async function confirmSaveNewItems(saveSelected: boolean) {
    if (!saveItemsPrompt) return;
    const afterId = saveItemsPrompt.shareAfterId;
    if (saveSelected) {
      const chosen = saveItemsPrompt.items.filter((i) => i.selected);
      if (chosen.length > 0) {
        setSavingCatalogItems(true);
        try {
          for (const it of chosen) {
            await createProduct({
              name: it.name,
              description: it.description || null,
              unit_price: it.unit_price,
              sku: it.sku.trim() || null,
            });
          }
          toast.success(`Saved ${chosen.length} ${chosen.length === 1 ? "item" : "items"} to Products`);
          loadProducts().then(setProducts);
        } catch (e: any) {
          toast.error(e?.message || "Could not save items");
        } finally {
          setSavingCatalogItems(false);
        }
      }
    }
    setSaveItemsPrompt(null);
    if (afterId) {
      const created = await loadDocumentById(afterId);
      if (created) setShareDoc(created);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs.filter((d) => {
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (!q) return true;
      return [d.doc_number, d.client_name, d.client_email].some((v) => (v || "").toLowerCase().includes(q));
    });
  }, [docs, search, statusFilter]);

  async function approve(d: BillingDoc) {
    await approveManually(d.id!, displayName || "Office");
    toast.success("Estimate approved");
    refresh();
  }

  async function convert(d: BillingDoc) {
    try {
      await convertToInvoice(d);
      toast.success("Invoice created from estimate");
      refresh();
    } catch (e: any) {
      toast.error(e?.message || "Conversion failed");
    }
  }

  async function togglePaid(d: BillingDoc) {
    await updateDocument(d.id!, { paid: !d.paid, status: !d.paid ? "paid" : "unpaid", amount_paid: !d.paid ? d.total : 0 });
    refresh();
  }

  async function remove(d: BillingDoc) {
    if (!confirm(`Delete ${d.doc_number}?`)) return;
    await deleteDocument(d.id!);
    refresh();
  }

  function renderList(kind: DocKind) {
    const rows = filtered.filter((d) => d.kind === kind);
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">{kind === "estimate" ? "Estimates" : "Invoices"}</CardTitle>
          <DocumentEditorDialog
            kind={kind}
            onSaved={handleAfterSave}
            trigger={<Button size="sm"><Plus className="h-4 w-4 mr-1" /> New {kind}</Button>}
          />
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-2 mb-3">
            <Input placeholder="Search number, client…" value={search} onChange={(e) => setSearch(e.target.value)} className="sm:max-w-xs" />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="sm:w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {(kind === "estimate" ? ["draft", "sent", "approved", "declined", "invoiced"] : ["unpaid", "paid"]).map((s) => (
                  <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No {kind}s yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table className="min-w-[760px]">
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>Number</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-medium">{d.doc_number}</TableCell>
                      <TableCell className="text-sm">
                        {d.client_name || "—"}
                        {d.job_id && (
                          <Link to="/" className="ml-2 text-xs text-primary hover:underline">job linked</Link>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">{d.issue_date || "—"}</TableCell>
                      <TableCell>
                        <Badge className={`${STATUS_TONE[d.status] || STATUS_TONE.draft} capitalize`}>{d.status}</Badge>
                        {d.signed_at && <span className="ml-1 text-[10px] text-muted-foreground">signed</span>}
                      </TableCell>
                      <TableCell className="text-right">{money(d.total)}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          <Button variant="ghost" size="icon" className="h-7 w-7" title="View" onClick={() => setViewDoc(d)}>
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <DocumentEditorDialog
                            kind={kind}
                            doc={d}
                            onSaved={handleAfterSave}
                            trigger={<Button variant="ghost" size="icon" className="h-7 w-7" title="Edit"><Pencil className="h-3.5 w-3.5" /></Button>}
                          />
                          <Button variant="ghost" size="icon" className="h-7 w-7" title="Share (email / link / PDF)" onClick={() => setShareDoc(d)}>
                            <Share2 className="h-3.5 w-3.5" />
                          </Button>
                          {kind === "estimate" && d.status !== "approved" && d.status !== "invoiced" && (
                            <Button variant="ghost" size="icon" className="h-7 w-7" title="Approve manually" onClick={() => approve(d)}>
                              <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                            </Button>
                          )}
                          {kind === "estimate" && d.status === "approved" && (
                            <Button variant="outline" size="sm" className="h-7" onClick={() => convert(d)}>
                              <FileUp className="h-3.5 w-3.5 mr-1" /> To invoice
                            </Button>
                          )}
                          {kind === "invoice" && (
                            <Button variant="outline" size="sm" className="h-7" onClick={() => togglePaid(d)}>
                              {d.paid ? "Mark unpaid" : "Mark paid"}
                            </Button>
                          )}
                          <Button variant="ghost" size="icon" className="h-7 w-7" title="Delete" onClick={() => remove(d)}>
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto px-4 py-3 flex items-center gap-2">
          <MobileNav className="lg:hidden" />
          <Link to="/" className="hidden lg:inline-flex">
            <Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4 mr-1" /> Dashboard</Button>
          </Link>
          <h1 className="text-lg font-semibold">Estimates &amp; Invoices</h1>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 space-y-5">
        <SmartCreateBox
          products={products}
          clients={clients}
          onDraftReady={(draft) => {
            setSmartDraft(draft);
            setSmartEditorOpen(true);
          }}
        />

        <Tabs defaultValue="estimates">
          <TabsList className="w-full sm:w-auto">
            <TabsTrigger value="estimates" className="gap-1.5"><FileText className="h-3.5 w-3.5" /> Estimates</TabsTrigger>
            <TabsTrigger value="invoices" className="gap-1.5"><Receipt className="h-3.5 w-3.5" /> Invoices</TabsTrigger>
            <TabsTrigger value="products" className="gap-1.5"><Package className="h-3.5 w-3.5" /> Products</TabsTrigger>
            <TabsTrigger value="categories" className="gap-1.5"><FolderTree className="h-3.5 w-3.5" /> Categories</TabsTrigger>
          </TabsList>
          <TabsContent value="estimates">{renderList("estimate")}</TabsContent>
          <TabsContent value="invoices">{renderList("invoice")}</TabsContent>
          <TabsContent value="products">
            <ProductsPanel onCatalogChanged={() => loadProducts().then(setProducts)} />
          </TabsContent>
          <TabsContent value="categories">
            <CategoriesPanel />
          </TabsContent>
        </Tabs>
      </main>

      <DocumentEditorDialog
        kind={smartDraft?.kind ?? "estimate"}
        open={smartEditorOpen}
        onOpenChange={(v) => { setSmartEditorOpen(v); if (!v) setSmartDraft(null); }}
        initialDraft={smartDraft}
        onSaved={handleAfterSave}
      />

      <ShareDocumentDialog
        doc={shareDoc}
        open={!!shareDoc}
        onOpenChange={(v) => !v && setShareDoc(null)}
        onUpdated={refresh}
        onOpenPdf={(d) => setViewDoc(d)}
      />

      <Dialog open={!!saveItemsPrompt} onOpenChange={(v) => !v && confirmSaveNewItems(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Save new items for next time?</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            Select any new line items you want to add to your Products catalog.
          </p>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {saveItemsPrompt?.items.map((it, idx) => (
              <div key={idx} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                <Checkbox
                  checked={it.selected}
                  onCheckedChange={(v) =>
                    setSaveItemsPrompt((prev) =>
                      prev ? { ...prev, items: prev.items.map((x, i) => (i === idx ? { ...x, selected: !!v } : x)) } : null,
                    )
                  }
                />
                <div className="min-w-0 flex-1">
                  <div className="font-medium truncate">{it.name || it.description}</div>
                  <div className="text-xs text-muted-foreground">{money(it.unit_price)}</div>
                </div>
                <Input
                  placeholder="SKU #"
                  value={it.sku}
                  onChange={(e) =>
                    setSaveItemsPrompt((prev) =>
                      prev ? { ...prev, items: prev.items.map((x, i) => (i === idx ? { ...x, sku: e.target.value } : x)) } : null,
                    )
                  }
                  className="w-24 h-7 text-xs"
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => confirmSaveNewItems(false)} disabled={savingCatalogItems}>Skip</Button>
            <Button onClick={() => confirmSaveNewItems(true)} disabled={savingCatalogItems}>
              {savingCatalogItems ? "Saving…" : "Save selected"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DocumentView doc={viewDoc} open={!!viewDoc} onOpenChange={(v) => !v && setViewDoc(null)} onUpdated={refresh} />
    </div>
  );
}
