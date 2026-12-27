import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Printer, HandCoins, Banknote } from "lucide-react";
import { toast } from "sonner";
import { AddressMap } from "./AddressMap";
import { DepositLines, SenderHeader } from "./DepositLines";
import { depositSummary, type JobDeposit } from "@/lib/deposit";
import { loadPaymentMethods, type PaymentMethod } from "@/lib/settings";
import { ProductPhotoThumb } from "./ProductPhotoThumb";
import { InvoicePaymentLines, InvoiceStatusBox, RecordPaymentDialog } from "./InvoicePayments";
import { invoiceBalance, paymentStatus, paymentsTotal, type InvoicePayment } from "@/lib/invoicePayments";
import {
  computeTotals, deleteInvoicePayment, docDiscountAmounts, itemGross, itemDiscount, loadDocumentById, loadInvoicePayments, loadItems, loadJobDeposit, money, recordDeposit,
  type BillingDoc, type BillingItem,
} from "@/lib/billing";

interface Props {
  doc: BillingDoc | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Called after a deposit is recorded so lists can refresh. */
  onUpdated?: () => void;
}

/** Read-only, print-friendly view of an estimate/invoice, including the signature audit block. */
export function DocumentView({ doc: docProp, open, onOpenChange, onUpdated }: Props) {
  const [fresh, setFresh] = useState<BillingDoc | null>(null);
  const doc = fresh && fresh.id === docProp?.id ? fresh : docProp;
  const [items, setItems] = useState<BillingItem[]>([]);
  const [jobDeposit, setJobDeposit] = useState<JobDeposit | null>(null);
  const [recording, setRecording] = useState(false);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [dep, setDep] = useState({ amount: "", date: "", method: "", checkNo: "" });
  const [savingDep, setSavingDep] = useState(false);
  const [payments, setPayments] = useState<InvoicePayment[]>([]);
  const [payOpen, setPayOpen] = useState(false);

  useEffect(() => {
    setPayments([]);
    if (open && doc?.id && doc.kind === "invoice") loadInvoicePayments(doc.id).then(setPayments).catch(() => setPayments([]));
  }, [open, doc?.id, doc?.kind]);

  useEffect(() => {
    setJobDeposit(null);
    setRecording(false);
    if (open && doc?.job_id) loadJobDeposit(doc.job_id).then(setJobDeposit).catch(() => setJobDeposit(null));
  }, [open, doc?.id, doc?.job_id]);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);

  useEffect(() => {
    if (open && doc?.id) loadItems(doc.id).then(setItems);
  }, [open, doc?.id]);

  useEffect(() => {
    const paths = (doc?.photos || []).filter(Boolean);
    if (!open || paths.length === 0) { setPhotoUrls([]); return; }
    let active = true;
    Promise.all(
      paths.map((p) => supabase.storage.from("check-photos").createSignedUrl(p, 3600).then(({ data }) => data?.signedUrl || "")),
    ).then((urls) => { if (active) setPhotoUrls(urls.filter(Boolean)); });
    return () => { active = false; };
  }, [open, doc?.photos]);

  if (!doc) return null;
  const totals = computeTotals(items, doc.discounts, doc.tax_rate);
  const docAmounts = docDiscountAmounts(items, doc.discounts);
  const deposit = depositSummary(doc, totals.total, jobDeposit);

  const isInvoice = doc.kind === "invoice";
  const pay = invoiceBalance(doc, totals.total, paymentsTotal(payments), jobDeposit);
  const payStatus = paymentStatus(doc, pay, new Date().toLocaleDateString("en-CA"));

  async function reloadPayments() {
    if (!doc?.id) return;
    const [updated, list, job] = await Promise.all([
      loadDocumentById(doc.id), loadInvoicePayments(doc.id), doc.job_id ? loadJobDeposit(doc.job_id) : null,
    ]);
    setFresh(updated);
    setPayments(list);
    setJobDeposit(job);
    onUpdated?.();
  }

  async function removePayment(p: InvoicePayment) {
    if (!doc?.id || !confirm(`Delete the ${money(p.amount)} payment from ${p.paid_at}?`)) return;
    try {
      await deleteInvoicePayment(doc.id, p.id);
      toast.success("Payment deleted");
    } catch (e: any) {
      toast.error(e?.message || "Could not delete the payment");
    }
    await reloadPayments().catch(() => undefined);
  }

  function startRecording() {
    setDep({ amount: String(deposit.due), date: new Date().toLocaleDateString("en-CA"), method: "", checkNo: "" });
    setRecording(true);
    if (methods.length === 0) loadPaymentMethods().then(setMethods).catch(() => setMethods([]));
  }

  async function saveDeposit() {
    const amount = Number(dep.amount);
    if (!doc?.id || !(amount > 0)) { toast.error("Enter the deposit amount."); return; }
    setSavingDep(true);
    try {
      await recordDeposit(doc, { amount, date: dep.date, method: dep.method, checkNo: dep.checkNo });
      const [updated, job] = await Promise.all([loadDocumentById(doc.id), doc.job_id ? loadJobDeposit(doc.job_id) : null]);
      setFresh(updated);
      setJobDeposit(job);
      setRecording(false);
      toast.success(doc.job_id ? "Deposit recorded and saved on the linked job" : "Deposit recorded");
      onUpdated?.();
    } catch (e: any) {
      toast.error(e?.message || "Could not record the deposit");
    } finally {
      setSavingDep(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto w-[calc(100vw-1rem)] sm:w-[calc(100%-2rem)]">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-2">
            <span>{doc.kind === "estimate" ? "Estimate" : "Invoice"} {doc.doc_number}</span>
            <span className="flex flex-wrap justify-end gap-1 print:hidden">
              {deposit.show && !deposit.paid && (
                <Button variant="outline" size="sm" onClick={startRecording}>
                  <HandCoins className="h-3.5 w-3.5 mr-1" /> Record deposit
                </Button>
              )}
              {isInvoice && pay.balance > 0 && (
                <Button variant="outline" size="sm" onClick={() => setPayOpen(true)}>
                  <Banknote className="h-3.5 w-3.5 mr-1" /> Record payment
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5 mr-1" /> Print / PDF
              </Button>
            </span>
          </DialogTitle>
        </DialogHeader>

        {recording && (
          <div className="rounded-md border bg-muted/40 p-3 space-y-2 print:hidden">
            <div className="text-xs font-medium">Record deposit</div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Amount</Label>
                <Input type="number" step="0.01" min="0" value={dep.amount} onChange={(e) => setDep((p) => ({ ...p, amount: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs">Date</Label>
                <Input type="date" value={dep.date} onChange={(e) => setDep((p) => ({ ...p, date: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs">Payment method</Label>
                <Select value={dep.method} onValueChange={(v) => setDep((p) => ({ ...p, method: v }))}>
                  <SelectTrigger><SelectValue placeholder={methods.length ? "Select method" : "Add methods in Settings"} /></SelectTrigger>
                  <SelectContent>
                    {methods.map((m) => <SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {dep.method.toLowerCase().includes("check") && (
                <div>
                  <Label className="text-xs">Check number</Label>
                  <Input value={dep.checkNo} onChange={(e) => setDep((p) => ({ ...p, checkNo: e.target.value }))} />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setRecording(false)}>Cancel</Button>
              <Button size="sm" onClick={saveDeposit} disabled={savingDep}>{savingDep ? "Saving…" : "Save deposit"}</Button>
            </div>
          </div>
        )}

        <div id="billing-print" className="space-y-4 text-sm">
          <SenderHeader d={doc} />
          {isInvoice && payStatus && (
            <InvoiceStatusBox
              status={payStatus} total={totals.total} balance={pay} payments={payments}
              dueDate={doc.due_date} today={new Date().toLocaleDateString("en-CA")}
            />
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-muted-foreground">Billed to</div>
              <div className="font-medium">{doc.client_name || "—"}</div>
              {doc.client_email && <div>{doc.client_email}</div>}
              {doc.client_phone && <div>{doc.client_phone}</div>}
              {doc.client_address && <div className="text-muted-foreground">{doc.client_address}</div>}
            </div>
            <div className="text-right">
              <div>Issued: {doc.issue_date || "—"}</div>
              <div>{doc.kind === "invoice" ? "Due" : "Valid until"}: {doc.due_date || "—"}</div>
              {!payStatus && <div className="capitalize">Status: {doc.status}</div>}
            </div>
          </div>

          <AddressMap address={doc.client_address} />

          <div className="overflow-x-auto print:overflow-visible">
<table className="w-full table-fixed text-sm">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="py-1 pr-2 text-left align-top">Item</th>
                <th className="w-12 py-1 pl-3 text-right align-top whitespace-nowrap">Qty</th>
                <th className="w-28 py-1 pl-4 text-right align-top whitespace-nowrap">Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id} className="border-b last:border-0">
                  <td className="py-1 pr-2 align-top break-words">
                    <div className="flex items-center gap-2">
                      {i.photo_path && <ProductPhotoThumb path={i.photo_path} alt={i.name || "Item photo"} className="h-12 w-12" />}
                      <div className="min-w-0">
                        <div className="font-medium">{i.name || i.description || "—"}</div>
                        {i.name && i.description && <div className="text-xs text-muted-foreground">{i.description}</div>}
                        {i.qty > 1 && <div className="text-xs text-muted-foreground">{i.qty} × {money(i.unit_price)}</div>}
                        {itemDiscount(i) > 0 && <div className="text-xs text-muted-foreground">Discount −{money(itemDiscount(i))}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="py-1 pl-3 text-right align-top tabular-nums whitespace-nowrap">{i.qty}</td>
                  <td className="py-1 pl-4 text-right align-top tabular-nums whitespace-nowrap">{money(itemGross(i) - itemDiscount(i))}</td>
                </tr>
              ))}
            </tbody>
          </table>
</div>

          <div className="ml-auto w-full sm:w-64 space-y-1">
            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{money(totals.subtotal)}</span></div>
            {totals.itemDiscountTotal > 0 && (
              <div className="flex justify-between"><span className="text-muted-foreground">Item discounts</span><span>-{money(totals.itemDiscountTotal)}</span></div>
            )}
            {doc.discounts.map((d, i) => (
              <div key={d.id} className="flex justify-between">
                <span className="text-muted-foreground">{d.label} {d.type === "percent" ? `(${d.value}%)` : ""}</span>
                <span>-{money(docAmounts[i] || 0)}</span>
              </div>
            ))}
            <div className="flex justify-between"><span className="text-muted-foreground">Tax ({doc.tax_rate}%)</span><span>{money(totals.tax_total)}</span></div>
            <div className="flex justify-between font-semibold border-t pt-1"><span>Total</span><span>{money(totals.total)}</span></div>
            {isInvoice
              ? <InvoicePaymentLines deposit={deposit} balance={pay} payments={payments} onDelete={removePayment} />
              : <DepositLines s={deposit} />}
            {deposit.paid && deposit.method && (
              <div className="text-right text-xs text-muted-foreground">Deposit paid by {deposit.method}</div>
            )}
          </div>

          {doc.notes && <div><div className="text-xs text-muted-foreground">Notes</div><p>{doc.notes}</p></div>}
          {doc.terms && <div><div className="text-xs text-muted-foreground">Terms</div><p>{doc.terms}</p></div>}

          {photoUrls.length > 0 && (
            <div>
              <div className="text-xs text-muted-foreground mb-1">Photos</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {photoUrls.map((u) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer">
                    <img src={u} alt="Attachment" className="h-24 w-full rounded border object-cover bg-muted" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {doc.signed_at ? (
            <div className="rounded-md border p-3 space-y-2">
              <div className="text-xs font-medium">Approved &amp; signed by client</div>
              {doc.signature_data_url && (
                <img src={doc.signature_data_url} alt="Client signature" className="h-20 bg-white rounded border" />
              )}
              <div className="text-xs text-muted-foreground space-y-0.5">
                <div>Name: {doc.signer_name}</div>
                <div>Date &amp; time: {new Date(doc.signed_at).toLocaleString()}</div>
                <div>IP address: {doc.signed_ip || "unknown"}</div>
                <div className="break-all">Device: {doc.signed_user_agent || "unknown"}</div>
              </div>
            </div>
          ) : doc.approved_at ? (
            <div className="rounded-md border p-3 text-xs text-muted-foreground">
              Manually approved by {doc.approved_by || "office"} on {new Date(doc.approved_at).toLocaleString()}
            </div>
          ) : null}
        </div>
      </DialogContent>
      {isInvoice && (
        <RecordPaymentDialog doc={payOpen ? doc : null} onOpenChange={(v) => !v && setPayOpen(false)} onSaved={() => { reloadPayments().catch(() => undefined); }} />
      )}
    </Dialog>
  );
}
