import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { loadPaymentMethods, type PaymentMethod } from "@/lib/settings";
import {
  loadDocumentById, loadInvoicePayments, loadJobDeposit, money, recordInvoicePayment, type BillingDoc,
} from "@/lib/billing";
import type { DepositSummary } from "@/lib/deposit";
import { invoiceBalance, latestPayment, paymentLabel, paymentsTotal, type InvoiceBalance, type InvoicePayment, type PaymentStatus } from "@/lib/invoicePayments";

/** Totals block of an invoice below "Total": earlier deposit, each payment and the balance due (staff view, client link, print). */
export function InvoicePaymentLines({ deposit, balance, payments, onDelete }: {
  deposit: DepositSummary;
  balance: InvoiceBalance;
  payments: Pick<InvoicePayment, "id" | "amount" | "method" | "paid_at" | "check_no" | "collected_by_name">[];
  /** Staff only: shows a delete button next to each payment. */
  onDelete?: (p: InvoicePayment) => void;
}) {
  return (
    <>
      {balance.earlier > 0 && (
        <div className="flex justify-between gap-2">
          <span className="text-muted-foreground">
            {deposit.paid ? `Deposit paid${deposit.paidAt ? ` on ${deposit.paidAt}` : ""}` : "Previously paid"}
          </span>
          <span>-{money(balance.earlier)}</span>
        </div>
      )}
      {payments.length > 0 && <div className="pt-1 text-xs text-muted-foreground">Payments</div>}
      {payments.map((p) => (
        <div key={p.id} className="flex items-center justify-between gap-2">
          <span className="min-w-0 break-words text-muted-foreground">{paymentLabel(p)}{p.collected_by_name ? ` · Collected by ${p.collected_by_name}` : ""}</span>
          <span className="flex shrink-0 items-center gap-1">
            -{money(p.amount)}
            {onDelete && (
              <Button
                variant="ghost" size="icon" className="h-6 w-6 print:hidden" title="Delete payment"
                aria-label={`Delete the ${money(p.amount)} payment`} onClick={() => onDelete(p as InvoicePayment)}
              >
                <Trash2 className="h-3 w-3 text-destructive" />
              </Button>
            )}
          </span>
        </div>
      ))}
      {deposit.show && !deposit.paid && balance.paid <= 0 && (
        <div className="flex justify-between gap-2">
          <span className="text-muted-foreground">Deposit due now{deposit.label ? ` (${deposit.label})` : ""}</span>
          <span>{money(deposit.due)}</span>
        </div>
      )}
      <div className="flex justify-between gap-2 border-t pt-1 font-semibold"><span>Balance due</span><span>{money(balance.balance)}</span></div>
    </>
  );
}

const INVOICE_STATUS_TONES: Record<PaymentStatus, { background: string; border: string; label: string; labelColor: string }> = {
  Paid: { background: "#ECFDF3", border: "#ABEFC6", label: "PAID IN FULL", labelColor: "#067647" },
  "Partially paid": { background: "#FFFAEB", border: "#FEDF89", label: "PARTIALLY PAID", labelColor: "#B54708" },
  "Payment Overdue": { background: "#FEF3F2", border: "#FECDCA", label: "PAYMENT OVERDUE", labelColor: "#B42318" },
  "Payment Due": { background: "#EFF4FF", border: "#B2CCFF", label: "PAYMENT DUE", labelColor: "#2563EB" },
};

/** Invoice payment status shown below the sender header in staff, client and printed views. */
export function InvoiceStatusBox({ status, total, balance, payments, dueDate, today }: {
  status: PaymentStatus;
  total: number;
  balance: InvoiceBalance;
  payments: InvoicePayment[];
  dueDate: string | null;
  today: string;
}) {
  const tone = INVOICE_STATUS_TONES[status];
  const last = latestPayment(payments);
  let amount = money(balance.balance);
  let detail = `Due by ${dueDate || "—"}. Balance due: ${money(balance.balance)}`;
  if (status === "Paid") {
    amount = money(total);
    detail = last
      ? `Paid ${last.paid_at}${last.method ? ` by ${last.method}` : ""}. Balance due: $0.00`
      : "Paid in full. Balance due: $0.00";
  } else if (status === "Partially paid") {
    amount = `${money(balance.balance)} due`;
    detail = `${money(balance.paid)} of ${money(total)} paid. Due ${dueDate || "—"}`;
  } else if (status === "Payment Overdue") {
    const days = dueDate
      ? Math.max(1, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`)) / 86400000))
      : 0;
    amount = `${money(balance.balance)} due`;
    detail = `Was due ${dueDate || "—"} · ${days} ${days === 1 ? "day" : "days"} late`;
  }
  return (
    <div className="w-full rounded-xl border p-4 [print-color-adjust:exact]" style={{ backgroundColor: tone.background, borderColor: tone.border }}>
      <div className="text-xs font-medium uppercase tracking-wider" style={{ color: tone.labelColor }}>{tone.label}</div>
      <div className="mt-1 text-2xl font-semibold" style={{ color: "#1E1B4B" }}>{amount}</div>
      <div className="mt-1 text-sm" style={{ color: "#667085" }}>{detail}</div>
    </div>
  );
}

/** Small form to record a payment on an invoice; pass `doc` to open it. */
export function RecordPaymentDialog({ doc, onOpenChange, onSaved }: {
  doc: BillingDoc | null;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [form, setForm] = useState({ amount: "", date: "", method: "", checkNo: "", note: "" });
  const [saving, setSaving] = useState(false);
  const docId = doc?.id;

  useEffect(() => {
    if (!docId) return;
    let active = true;
    setBalance(null);
    setForm({ amount: "", date: new Date().toLocaleDateString("en-CA"), method: "", checkNo: "", note: "" });
    loadPaymentMethods().then((m) => { if (active) setMethods(m); }).catch(() => undefined);
    (async () => {
      const current = await loadDocumentById(docId);
      if (!current) throw new Error("missing");
      const [payments, job] = await Promise.all([loadInvoicePayments(docId), current.job_id ? loadJobDeposit(current.job_id) : null]);
      const due = invoiceBalance(current, current.total, paymentsTotal(payments), job).balance;
      if (!active) return;
      setBalance(due);
      setForm((f) => ({ ...f, amount: due > 0 ? String(due) : "" }));
    })().catch(() => { if (active) { toast.error("Could not load this invoice"); onOpenChange(false); } });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  async function save() {
    const amount = Math.round(Number(form.amount) * 100) / 100;
    if (!docId || balance == null) return;
    if (!(amount > 0)) { toast.error("Enter the payment amount."); return; }
    if (amount > balance) { toast.error(`The payment can't be more than the balance due (${money(balance)}).`); return; }
    if (!form.method && methods.length > 0) { toast.error("Choose a payment type."); return; }
    if (!form.date) { toast.error("Choose the payment date."); return; }
    setSaving(true);
    try {
      await recordInvoicePayment(docId, { amount, date: form.date, method: form.method, checkNo: form.checkNo, note: form.note });
      toast.success(amount >= balance ? "Payment recorded — invoice paid" : "Payment recorded");
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message || "Could not record the payment");
    } finally {
      setSaving(false);
      onSaved?.();
    }
  }

  return (
    <Dialog open={!!doc} onOpenChange={onOpenChange}>
      <DialogContent compact className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Record payment{doc ? ` · ${doc.doc_number}` : ""}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label className="text-xs" htmlFor="pay-amount">Amount</Label>
            <Input
              id="pay-amount" type="number" inputMode="decimal" step="0.01" min="0" max={balance ?? undefined}
              value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
            />
            <p className="mt-1 text-xs text-muted-foreground">{balance == null ? "Loading balance…" : `Balance due ${money(balance)}`}</p>
          </div>
          <div>
            <Label className="text-xs" htmlFor="pay-date">Date</Label>
            <Input id="pay-date" type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
          </div>
          <div className="col-span-2">
            <Label className="text-xs">Payment type</Label>
            <Select value={form.method} onValueChange={(v) => setForm((f) => ({ ...f, method: v }))}>
              <SelectTrigger aria-label="Payment type"><SelectValue placeholder={methods.length ? "Select type" : "Add methods in Settings"} /></SelectTrigger>
              <SelectContent>
                {methods.map((m) => <SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs" htmlFor="pay-check">Check # (optional)</Label>
            <Input id="pay-check" value={form.checkNo} maxLength={40} onChange={(e) => setForm((f) => ({ ...f, checkNo: e.target.value }))} />
          </div>
          <div>
            <Label className="text-xs" htmlFor="pay-note">Note (optional)</Label>
            <Input id="pay-note" value={form.note} maxLength={200} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving || balance == null || balance <= 0}>{saving ? "Saving…" : "Save payment"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
