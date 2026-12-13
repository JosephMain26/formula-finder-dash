import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, Loader2, Receipt, Zap } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DocumentEditorDialog } from "@/components/billing/DocumentEditorDialog";
import type { SmartDraftResult } from "@/components/billing/SmartCreateBox";
import { emptyItem, loadDocumentsForJob, loadSenderProfiles, money, type BillingDoc, type BillingItem, type DocKind } from "@/lib/billing";
import { draftJobLineItems } from "@/lib/billingAi.functions";
import { buildJobLines, jobToDocFields, type ClientForDoc, type DraftLine } from "@/lib/jobDocLink";
import { loadProductCategories, loadProducts } from "@/lib/products";
import { depositSummary, type JobDeposit } from "@/lib/deposit";

/** Linked estimates/invoices with their deposit due / paid / balance, shown next to the job's deposit fields. */
export function JobDocDeposits({ jobId, jobDeposit }: { jobId: string; jobDeposit: JobDeposit }) {
  const [docs, setDocs] = useState<BillingDoc[]>([]);
  useEffect(() => {
    loadDocumentsForJob(jobId).then(setDocs).catch(() => setDocs([]));
  }, [jobId]);
  const rows = docs.map((d) => ({ d, s: depositSummary(d, d.total, jobDeposit) })).filter((r) => r.s.show);
  if (rows.length === 0) return null;
  return (
    <ul className="space-y-1 text-xs">
      {rows.map(({ d, s }) => (
        <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-md border bg-background px-2 py-1.5">
          <span className="font-medium capitalize">{d.kind} {d.doc_number}</span>
          <span>Deposit due {money(s.due)}</span>
          <span>{s.paid ? `Paid ${money(s.paidAmount)}${s.paidAt ? ` on ${s.paidAt}` : ""}` : "Not paid"}</span>
          <span className="ml-auto font-medium">Balance {money(s.balance)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Compact billing section shown inside the job form (edit mode). */
export function JobBillingLink({ jobId }: { jobId: string }) {
  const [docs, setDocs] = useState<BillingDoc[]>([]);
  const [draft, setDraft] = useState<SmartDraftResult | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const suggestLines = useServerFn(draftJobLineItems);

  function refresh() {
    loadDocumentsForJob(jobId).then(setDocs).catch(() => setDocs([]));
  }
  useEffect(refresh, [jobId]);

  /** Builds an unsaved draft from the saved job and opens the editor; nothing is stored until Save. */
  async function createFromJob(kind: DocKind) {
    setPreparing(true);
    try {
      const { data: job, error } = await supabase.from("jobs").select("*").eq("id", jobId).maybeSingle();
      if (error || !job) throw new Error("Could not load this job.");
      const [products, cats, senders, clientRes] = await Promise.all([
        loadProducts(),
        loadProductCategories(),
        loadSenderProfiles().catch(() => []),
        job.client_id
          ? (supabase as any).from("clients").select("id,name,phone,email,address").eq("id", job.client_id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      const active = products.filter((p) => p.active);
      const fields = jobToDocFields(job, (clientRes?.data as ClientForDoc | null) ?? null, senders);

      let suggested: DraftLine[] | null = null;
      try {
        const res = await suggestLines({
          data: {
            job: {
              job_type: job.job_type,
              comp_type: job.comp_type,
              price: job.price,
              parts: job.parts,
              co_parts: job.co_parts,
              notes: job.notes ? job.notes.slice(0, 4000) : null,
            },
            products: active.slice(0, 300).map((p) => ({
              id: p.id,
              name: p.name,
              sku: p.sku,
              unit_price: Number(p.unit_price) || 0,
              category: cats.find((c) => c.id === p.category_id)?.name ?? null,
            })),
          },
        });
        if (res.ok) suggested = res.items;
      } catch {
        suggested = null;
      }
      if (!suggested) toast.info("Couldn't suggest line items — added one line at the job price.");

      const items: BillingItem[] = buildJobLines(suggested, job, active).map((l, i) => {
        const p = l.product_id ? active.find((x) => x.id === l.product_id) : undefined;
        return {
          ...emptyItem(i),
          name: l.description,
          description: p?.description || "",
          qty: l.qty,
          unit_price: l.unit_price,
          photo_path: p?.photo_path || null,
        };
      });

      setDraft({
        kind,
        client_id: fields.client_id,
        client_name: fields.client_name,
        client_email: fields.client_email,
        client_phone: fields.client_phone,
        client_address: fields.client_address,
        notes: fields.notes,
        tax_rate: 0,
        discounts: [],
        items,
        unsavedItems: [],
        fromJob: true,
        issue_date: fields.issue_date,
        sender: fields.sender,
      });
      setEditorOpen(true);
    } catch (e: any) {
      toast.error(e?.message || "Could not prepare the document.");
    } finally {
      setPreparing(false);
    }
  }

  return (
    <div className="md:col-span-2 mt-2 pt-3 border-t">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
          <Receipt className="h-3.5 w-3.5" /> Estimates &amp; Invoices
        </label>
        <div className="flex shrink-0">
          <Button
            type="button" variant="outline" size="sm" className="rounded-r-none"
            disabled={preparing} onClick={() => createFromJob("invoice")}
          >
            {preparing ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Zap className="h-3.5 w-3.5 mr-1" />}
            {preparing ? "Filling from job…" : "Create invoice"}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="rounded-l-none border-l-0 px-2" disabled={preparing} aria-label="More create options">
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => createFromJob("invoice")}>Create invoice</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => createFromJob("estimate")}>Create estimate</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <DocumentEditorDialog
        kind={draft?.kind ?? "invoice"}
        open={editorOpen}
        onOpenChange={(v) => { setEditorOpen(v); if (!v) setDraft(null); }}
        initialDraft={draft}
        presetJobId={jobId}
        onSaved={refresh}
      />
      {docs.length === 0 ? (
        <p className="text-xs text-muted-foreground mt-1">
          Nothing linked yet. Create one here, or attach an existing document from the{" "}
          <Link to="/billing" className="text-primary hover:underline">Billing page</Link>.
        </p>
      ) : (
        <ul className="mt-2 space-y-1">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-2 text-sm">
              <Badge variant="outline" className="capitalize">{d.kind}</Badge>
              <span className="font-medium">{d.doc_number}</span>
              <span className="text-muted-foreground capitalize">· {d.status}</span>
              <span className="ml-auto">{money(d.total)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
