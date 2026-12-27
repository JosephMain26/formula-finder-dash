import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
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
import { ArrowLeft, Plus, Pencil, Trash2, Eye, CheckCircle2, FileUp, Share2, Package, FileText, Receipt, FolderTree, Banknote } from "lucide-react";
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
  approveManually, convertToInvoice, deleteDocument, loadDocumentById, loadDocuments, loadItems,
  money, updateDocument, type BillingDoc, type DocKind,
} from "@/lib/billing";
import { JobDialog } from "@/components/AddJobDialog";
import { docToJobPrefill } from "@/lib/jobDocLink";
import { doubleTap, openRowEditor, singleClickLater, DOUBLE_TAP_ROW } from "@/lib/doubleTap";

/** Documents where the user answered "Not now" to "Create a job for this …?". */
const JOB_PROMPT_DISMISSED_KEY = "billing.jobPromptDismissed";
function readDismissedJobPrompts(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(JOB_PROMPT_DISMISSED_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function dismissJobPrompt(id: string) {
  try {
    localStorage.setItem(JOB_PROMPT_DISMISSED_KEY, JSON.stringify([...readDismissedJobPrompts(), id].slice(-500)));
  } catch {
    /* storage unavailable: the prompt only appears right after the first save anyway */
  }
}

import { StatusPill } from "@/components/StatusBadge";
import { ATTENTION_LABELS, attentionKind, needsAttention, type AttentionKey } from "@/lib/homeAttention";
import { todayStr } from "@/lib/quotes";
import { RecordPaymentDialog } from "@/components/billing/InvoicePayments";
import { invoiceBalance, paymentStatus, PAYMENT_STATUSES } from "@/lib/invoicePayments";

/** Balance and the status shown for a document: the payment status for invoices, the stored one otherwise. */
function payInfo(d: BillingDoc) {
  const balance = invoiceBalance(d, d.total, d.payments_total ?? 0, d.job_deposit);
  return { balance: balance.balance, status: paymentStatus(d, balance, todayStr()) ?? d.status };
}

export const Route = createFileRoute("/billing")({
  // ?new=invoice|estimate opens the editor straight away (used by the phone + button).
  // ?filter=awaiting|overdue|deposit shows only those documents (used by "Needs attention" on the home page).
  validateSearch: (search: Record<string, unknown>): { new?: DocKind; filter?: AttentionKey } => {
    const n = search["new"];
    const f = search["filter"];
    return {
      ...(n === "invoice" || n === "estimate" ? { new: n } : {}),
      ...(f === "awaiting" || f === "overdue" || f === "deposit" ? { filter: f } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Estimates & Invoices | Jobz Track" },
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
  const [payDoc, setPayDoc] = useState<BillingDoc | null>(null);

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

  // New estimate/invoice requested from outside the page (?new=…): open the usual editor once, then clean the URL.
  const { new: requestedNew, filter: attention } = Route.useSearch();
  const navigate = useNavigate();
  const [tab, setTab] = useState("estimates");
  const [quickNew, setQuickNew] = useState<{ kind: DocKind; open: boolean }>({ kind: "estimate", open: false });
  useEffect(() => {
    if (!requestedNew) return;
    setTab(requestedNew === "invoice" ? "invoices" : "estimates");
    setQuickNew({ kind: requestedNew, open: true });
    navigate({ to: "/billing", search: {}, replace: true });
  }, [requestedNew, navigate]);

  // "Needs attention" filter from the home page: jobs that already received a deposit count as paid.
  const [jobsWithDeposit, setJobsWithDeposit] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (attention !== "deposit") return;
    supabase.from("jobs").select("id").eq("deposit_received", true).then(({ data }) => {
      setJobsWithDeposit(new Set((data ?? []).map((j) => j.id)));
    });
  }, [attention]);
  const attentionDocs = useMemo(
    () => (attention ? docs.filter((d) => needsAttention({ ...d, balance: payInfo(d).balance }, attention, todayStr(), jobsWithDeposit)) : []),
    [docs, attention, jobsWithDeposit],
  );
  useEffect(() => {
    if (!attention) return;
    const kind = attentionKind(attention) ?? (attentionDocs.some((d) => d.kind === "estimate") || attentionDocs.length === 0 ? "estimate" : "invoice");
    setTab(kind === "invoice" ? "invoices" : "estimates");
  }, [attention, attentionDocs]);

  // "Create a job for this estimate/invoice?" after the first save of a document with no job.
  const [jobPrompt, setJobPrompt] = useState<{ res: SavedDocResult; doc: BillingDoc } | null>(null);
  const [jobForm, setJobForm] = useState<{
    res: SavedDocResult; docId: string; docNumber: string; prefill: ReturnType<typeof docToJobPrefill>; open: boolean;
  } | null>(null);

  async function handleAfterSave(res?: SavedDocResult) {
    await refresh();
    if (!res) return;
    if (res.isNew && !res.jobId && !readDismissedJobPrompts().includes(res.id)) {
      const created = await loadDocumentById(res.id);
      if (created) {
        setJobPrompt({ res, doc: created });
        return;
      }
    }
    await continueAfterSave(res);
  }

  async function startJobFromDoc() {
    if (!jobPrompt) return;
    const { res, doc } = jobPrompt;
    const items = await loadItems(res.id).catch(() => []);
    setJobPrompt(null);
    // Open the job form once the prompt has closed (two dialogs swapping at once can leave the page unclickable).
    setTimeout(() => {
      setJobForm({ res, docId: res.id, docNumber: doc.doc_number, prefill: docToJobPrefill(doc, items[0] ?? null), open: true });
    }, 150);
  }

  async function linkJobToDoc(docId: string, docNumber: string, jobId: string) {
    try {
      await updateDocument(docId, { job_id: jobId });
      toast.success(`Job created and linked to ${docNumber}`);
    } catch (e: any) {
      toast.error(e?.message || "The job was saved, but linking it to the document failed.");
    }
    refresh();
  }

  async function continueAfterSave(res: SavedDocResult) {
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
    return (attention ? attentionDocs : docs).filter((d) => {
      if (statusFilter !== "all" && payInfo(d).status !== statusFilter) return false;
      if (!q) return true;
      return [d.doc_number, d.client_name, d.client_email].some((v) => (v || "").toLowerCase().includes(q));
    });
  }, [docs, search, statusFilter, attention, attentionDocs]);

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

  async function remove(d: BillingDoc) {
    if (!confirm(`Delete ${d.doc_number}?`)) return;
    await deleteDocument(d.id!);
    refresh();
  }

  function renderActions(d: BillingDoc, kind: DocKind) {
    return (
      <div className="flex flex-wrap gap-1">
        <Button variant="ghost" size="icon" className="h-7 w-7" title="View" onClick={() => setViewDoc(d)}>
          <Eye className="h-3.5 w-3.5" />
        </Button>
        <DocumentEditorDialog
          kind={kind}
          doc={d}
          onSaved={handleAfterSave}
          trigger={<Button variant="ghost" size="icon" className="h-7 w-7" title="Edit" data-row-edit><Pencil className="h-3.5 w-3.5" /></Button>}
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
        {kind === "invoice" && payInfo(d).balance > 0 && (
          <Button variant="outline" size="sm" className="h-7" onClick={() => setPayDoc(d)}>
            <Banknote className="h-3.5 w-3.5 mr-1" /> Record payment
          </Button>
        )}
        <Button variant="ghost" size="icon" className="h-7 w-7" title="Delete" onClick={() => remove(d)}>
          <Trash2 className="h-3.5 w-3.5 text-destructive" />
        </Button>
      </div>
    );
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
                {(kind === "estimate" ? ["draft", "sent", "approved", "declined", "invoiced"] : PAYMENT_STATUSES).map((s) => (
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
            <>
            {/* Phones: one card per document; tapping it opens the document. */}
            <div className="space-y-2 md:hidden">
              {rows.map((d) => (
                <div key={d.id} {...doubleTap(openRowEditor)} className={`${DOUBLE_TAP_ROW} rounded-lg border bg-card`}>
                  <button
                    type="button"
                    data-double-tap-ok
                    onClick={() => singleClickLater(() => setViewDoc(d))}
                    className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-3 p-3 text-left"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">{d.doc_number}</div>
                      <div className="truncate text-sm">{d.client_name || "—"}</div>
                      <div className="text-xs text-muted-foreground">
                        {d.issue_date || "—"}
                        {d.job_id && <span> · job linked</span>}
                        {d.signed_at && <span> · signed</span>}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <div className="font-semibold">{money(d.total)}</div>
                      {kind === "invoice" && <div className="text-xs text-muted-foreground">Balance {money(payInfo(d).balance)}</div>}
                      <StatusPill status={payInfo(d).status} fallbackClass={STATUS_TONE[d.status] || STATUS_TONE.draft} className={payInfo(d).status === d.status ? "capitalize" : ""} />
                    </div>
                  </button>
                  <div className="border-t px-2 py-1 [&_button]:h-10 [&_button]:min-w-10">
                    {renderActions(d, kind)}
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <Table className="min-w-[760px]">
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>Number</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    {kind === "invoice" && <TableHead className="text-right">Balance</TableHead>}
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((d) => (
                    <TableRow key={d.id} {...doubleTap(openRowEditor)} className={DOUBLE_TAP_ROW}>
                      <TableCell className="font-medium">{d.doc_number}</TableCell>
                      <TableCell className="text-sm">
                        {d.client_name || "—"}
                        {d.job_id && (
                          <Link to="/" className="ml-2 text-xs text-primary hover:underline">job linked</Link>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">{d.issue_date || "—"}</TableCell>
                      <TableCell>
                        <StatusPill status={payInfo(d).status} fallbackClass={STATUS_TONE[d.status] || STATUS_TONE.draft} className={payInfo(d).status === d.status ? "capitalize" : ""} />
                        {d.signed_at && <span className="ml-1 text-[10px] text-muted-foreground">signed</span>}
                      </TableCell>
                      <TableCell className="text-right">{money(d.total)}</TableCell>
                      {kind === "invoice" && <TableCell className="text-right tabular-nums">{money(payInfo(d).balance)}</TableCell>}
                      <TableCell>
                        {renderActions(d, kind)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            </>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto px-4 py-3 flex items-center gap-2">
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

        {attention && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-secondary px-3 py-2 text-sm text-secondary-foreground">
            <span className="min-w-0 flex-1">Showing only: <strong>{ATTENTION_LABELS[attention].toLowerCase()}</strong> ({attentionDocs.length})</span>
            <Button variant="outline" size="sm" onClick={() => navigate({ to: "/billing", search: {}, replace: true })}>Show all</Button>
          </div>
        )}

        <Tabs value={tab} onValueChange={setTab}>
          {/* Phones: four equal segments, icon above a short label. From sm up: the usual inline tabs. */}
          <TabsList className="w-full max-sm:grid max-sm:h-auto max-sm:grid-cols-4 sm:w-auto">
            {([
              ["estimates", "Estimates", FileText],
              ["invoices", "Invoices", Receipt],
              ["products", "Products", Package],
              ["categories", "Categories", FolderTree],
            ] as const).map(([value, label, Icon]) => (
              <TabsTrigger
                key={value}
                value={value}
                className="gap-1.5 max-sm:min-h-12 max-sm:min-w-0 max-sm:flex-col max-sm:gap-0.5 max-sm:px-0.5 max-sm:py-1.5 max-sm:text-[11px] max-sm:leading-tight"
              >
                <Icon className="h-3.5 w-3.5 max-sm:h-4 max-sm:w-4" /> {label}
              </TabsTrigger>
            ))}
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

      <DocumentEditorDialog
        kind={quickNew.kind}
        open={quickNew.open}
        onOpenChange={(v) => setQuickNew((q) => ({ ...q, open: v }))}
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

      <Dialog
        open={!!jobPrompt}
        onOpenChange={(v) => {
          if (v || !jobPrompt) return;
          const { res } = jobPrompt;
          dismissJobPrompt(res.id);
          setJobPrompt(null);
          continueAfterSave(res);
        }}
      >
        <DialogContent compact className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Create a job for this {jobPrompt?.doc.kind ?? "document"}?</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            {jobPrompt?.doc.doc_number} isn't linked to a job yet. The new job is filled in from it and stays linked, so deposits stay in sync.
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                if (!jobPrompt) return;
                const { res } = jobPrompt;
                dismissJobPrompt(res.id);
                setJobPrompt(null);
                continueAfterSave(res);
              }}
            >
              Not now
            </Button>
            <Button onClick={startJobFromDoc}>Create job</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {jobForm && (
        <JobDialog
          trigger={<span hidden />}
          open={jobForm.open}
          prefill={jobForm.prefill}
          onJobSaved={() => {}}
          onJobCreated={(jobId) => linkJobToDoc(jobForm.docId, jobForm.docNumber, jobId)}
          onOpenChange={(v) => {
            if (v || !jobForm.open) return;
            // Stay mounted so the job form's own follow-up (new client popup) can still show.
            setJobForm({ ...jobForm, open: false });
            continueAfterSave(jobForm.res);
          }}
        />
      )}

      <DocumentView doc={viewDoc} open={!!viewDoc} onOpenChange={(v) => !v && setViewDoc(null)} onUpdated={refresh} />
      <RecordPaymentDialog doc={payDoc} onOpenChange={(v) => !v && setPayDoc(null)} onSaved={refresh} />
    </div>
  );
}
