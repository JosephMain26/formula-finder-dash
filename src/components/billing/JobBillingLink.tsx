import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Receipt } from "lucide-react";
import { DocumentEditorDialog } from "@/components/billing/DocumentEditorDialog";
import { loadDocumentsForJob, money, type BillingDoc } from "@/lib/billing";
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

  function refresh() {
    loadDocumentsForJob(jobId).then(setDocs).catch(() => setDocs([]));
  }
  useEffect(refresh, [jobId]);

  return (
    <div className="md:col-span-2 mt-2 pt-3 border-t">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
          <Receipt className="h-3.5 w-3.5" /> Estimates &amp; Invoices
        </label>
        <div className="flex gap-1">
          <DocumentEditorDialog
            kind="estimate" presetJobId={jobId} onSaved={refresh}
            trigger={<Button type="button" variant="outline" size="sm">New estimate</Button>}
          />
          <DocumentEditorDialog
            kind="invoice" presetJobId={jobId} onSaved={refresh}
            trigger={<Button type="button" variant="outline" size="sm">New invoice</Button>}
          />
        </div>
      </div>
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
