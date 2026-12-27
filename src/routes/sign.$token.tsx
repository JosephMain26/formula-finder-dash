import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { SignaturePad } from "@/components/billing/SignaturePad";
import { getPublicDocument, signDocument } from "@/lib/billing.functions";
import { AddressMap } from "@/components/billing/AddressMap";
import { DepositLines, SenderHeader } from "@/components/billing/DepositLines";
import { InvoicePaymentLines, InvoiceStatusBox } from "@/components/billing/InvoicePayments";
import { invoiceBalance, paymentStatus, paymentsTotal, type InvoicePayment } from "@/lib/invoicePayments";
import { depositSummary, type DepositType, type JobDeposit } from "@/lib/deposit";
import { computeTotals, docDiscountAmounts, itemDiscount, itemGross, money, type BillingItem, type DiscountRule } from "@/lib/billing";

export const Route = createFileRoute("/sign/$token")({
  head: () => ({
    meta: [
      { title: "Review & Sign Your Estimate" },
      { name: "description", content: "Review your estimate and approve it with your signature." },
      { property: "og:title", content: "Review & Sign Your Estimate" },
      { property: "og:description", content: "Review your estimate and approve it with your signature." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SignPage,
});

type PublicDoc = {
  id: string;
  kind: string;
  doc_number: string;
  status: string;
  client_name: string | null;
  client_address: string | null;
  issue_date: string | null;
  due_date: string | null;
  tax_rate: number;
  notes: string | null;
  terms: string | null;
  discounts: DiscountRule[];
  total: number;
  signer_name: string | null;
  signature_data_url: string | null;
  signed_ip: string | null;
  signed_at: string | null;
  signed_user_agent: string | null;
  amount_paid: number;
  sender_name: string | null;
  sender_phone: string | null;
  sender_email: string | null;
  sender_address: string | null;
  sender_website: string | null;
  deposit_enabled: boolean;
  deposit_type: DepositType;
  deposit_value: number;
  deposit_paid: boolean;
  deposit_paid_at: string | null;
  deposit_payment_method: string | null;
};

function SignPage() {
  const { token } = Route.useParams();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [reason, setReason] = useState<string>("");
  const [doc, setDoc] = useState<PublicDoc | null>(null);
  const [items, setItems] = useState<BillingItem[]>([]);
  const [itemPhotos, setItemPhotos] = useState<Record<string, string>>({});
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [jobDeposit, setJobDeposit] = useState<JobDeposit | null>(null);
  const [payments, setPayments] = useState<InvoicePayment[]>([]);
  const [fullName, setFullName] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    try {
      const res = await getPublicDocument({ data: { token } });
      if (!res.ok) { setReason(res.reason); setState("error"); return; }
      setDoc(res.doc as PublicDoc);
      setPhotoUrls(res.photo_urls);
      setJobDeposit(res.job_deposit);
      setPayments(res.payments);
      setItems((res.items as any[]).map((i) => ({
        id: i.id, name: i.item_name || "", description: i.description, qty: Number(i.qty), unit_price: Number(i.unit_price),
        discount_type: i.discount_type, discount_value: Number(i.discount_value), sort_order: Number(i.sort_order),
      })));
      setItemPhotos(Object.fromEntries((res.items as any[]).filter((i) => i.photo_url).map((i) => [i.id, i.photo_url as string])));
      setState("ready");
    } catch {
      setReason("error");
      setState("error");
    }
  }

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [token]);

  async function submit() {
    if (fullName.trim().length < 2) { toast.error("Please type your full name."); return; }
    if (!signature) { toast.error("Please draw your signature."); return; }
    setSubmitting(true);
    try {
      const res = await signDocument({ data: { token, fullName: fullName.trim(), signature } });
      if (!res.ok) { toast.error(res.reason === "already_signed" ? "This document was already signed." : "This link is no longer valid."); }
      else toast.success("Thank you — your approval was recorded.");
      await load();
    } catch (e: any) {
      toast.error(e?.message || "Could not submit signature");
    } finally {
      setSubmitting(false);
    }
  }

  if (state === "loading") return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;
  if (state === "error" || !doc) {
    return (
      <div className="min-h-screen grid place-items-center px-4">
        <div className="text-center">
          <h1 className="text-xl font-semibold">Link unavailable</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {reason === "expired" ? "This approval link has expired. Please ask us for a new one." : "We couldn't find this document."}
          </p>
        </div>
      </div>
    );
  }

  const totals = computeTotals(items, doc.discounts || [], doc.tax_rate);
  const docAmounts = docDiscountAmounts(items, doc.discounts || []);
  const isEstimate = doc.kind === "estimate";
  const deposit = depositSummary(
    {
      deposit_enabled: !!doc.deposit_enabled,
      deposit_type: doc.deposit_type === "amount" ? "amount" : "percent",
      deposit_value: Number(doc.deposit_value) || 0,
      deposit_paid: !!doc.deposit_paid,
      deposit_paid_at: doc.deposit_paid_at,
      deposit_payment_method: doc.deposit_payment_method,
      amount_paid: Number(doc.amount_paid) || 0,
    },
    totals.total,
    jobDeposit,
  );
  const titleLabel = isEstimate ? "Estimate" : "Invoice";
  const depositFields = {
    deposit_enabled: !!doc.deposit_enabled,
    deposit_type: doc.deposit_type === "amount" ? ("amount" as const) : ("percent" as const),
    deposit_value: Number(doc.deposit_value) || 0,
    deposit_paid: !!doc.deposit_paid,
    deposit_paid_at: doc.deposit_paid_at,
    deposit_payment_method: doc.deposit_payment_method,
    amount_paid: Number(doc.amount_paid) || 0,
  };
  const pay = invoiceBalance(depositFields, totals.total, paymentsTotal(payments), jobDeposit);
  const payStatus = paymentStatus(doc, pay, new Date().toLocaleDateString("en-CA"));

  return (
    <div className="min-h-screen bg-muted/30 py-8 px-4">
      <div className="mx-auto max-w-2xl space-y-4">
        <Card>
          {doc.sender_name && <div className="px-6 pt-6 text-sm"><SenderHeader d={doc} /></div>}
          {!isEstimate && payStatus && (
            <div className="px-6 pt-4">
              <InvoiceStatusBox
                status={payStatus} total={totals.total} balance={pay} payments={payments}
                dueDate={doc.due_date} today={new Date().toLocaleDateString("en-CA")}
              />
            </div>
          )}
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div>
              <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
                {titleLabel} {doc.doc_number}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                For {doc.client_name || "you"} · Issued {doc.issue_date || "—"}
                {doc.due_date ? ` · ${isEstimate ? "Valid until" : "Due"} ${doc.due_date}` : ""}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => window.print()} className="print:hidden">
              Print / PDF
            </Button>
          </CardHeader>
          <CardContent className="text-sm space-y-4">
            {doc.client_address && (
              <div className="space-y-2">
                <div>
                  <div className="text-xs text-muted-foreground">Job address</div>
                  <div>{doc.client_address}</div>
                </div>
                <AddressMap address={doc.client_address} />
              </div>
            )}
            <div className="overflow-x-auto print:overflow-visible">
<table className="w-full table-fixed">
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
                        {i.id && itemPhotos[i.id] && (
                          <img src={itemPhotos[i.id]} alt={i.name || "Item photo"} className="h-12 w-12 shrink-0 rounded border object-cover bg-muted" />
                        )}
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
              {(doc.discounts || []).map((d, i) => (
                <div key={d.id} className="flex justify-between">
                  <span className="text-muted-foreground">{d.label}{d.type === "percent" ? ` (${d.value}%)` : ""}</span>
                  <span>-{money(docAmounts[i] || 0)}</span>
                </div>
              ))}
              <div className="flex justify-between"><span className="text-muted-foreground">Tax ({doc.tax_rate}%)</span><span>{money(totals.tax_total)}</span></div>
              <div className="flex justify-between font-semibold border-t pt-1"><span>Total</span><span>{money(totals.total)}</span></div>
              {isEstimate
                ? <DepositLines s={deposit} />
                : <InvoicePaymentLines deposit={deposit} balance={pay} payments={payments} />}
            </div>

            {doc.notes && <div><div className="text-xs text-muted-foreground">Notes</div><p>{doc.notes}</p></div>}
            {doc.terms && <div><div className="text-xs text-muted-foreground">Terms</div><p>{doc.terms}</p></div>}
            {photoUrls.length > 0 && (
              <div>
                <div className="text-xs text-muted-foreground mb-1">Photos</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {photoUrls.map((url, index) => (
                    <a key={url} href={url} target="_blank" rel="noreferrer" aria-label={`Open attachment ${index + 1} full size`}>
                      <img src={url} alt={`Attachment ${index + 1}`} loading="lazy" className="h-24 w-full rounded border object-cover bg-muted" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {!isEstimate ? null : doc.signed_at ? (
          <Card>
            <CardHeader><CardTitle className="text-base">Approved</CardTitle></CardHeader>
            <CardContent className="text-sm space-y-2">
              {doc.signature_data_url && <img src={doc.signature_data_url} alt="Signature" className="h-20 bg-white rounded border" />}
              <div className="text-xs text-muted-foreground space-y-0.5">
                <div>Signed by: {doc.signer_name}</div>
                <div>Date &amp; time: {new Date(doc.signed_at).toLocaleString()}</div>
                <div>IP address: {doc.signed_ip || "unknown"}</div>
                <div className="break-all">Device: {doc.signed_user_agent || "unknown"}</div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader><CardTitle className="text-base">Approve this estimate</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label className="text-xs">Your full name</Label>
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} placeholder="Type your full name" />
              </div>
              <div>
                <Label className="text-xs">Signature</Label>
                <SignaturePad onChange={setSignature} />
              </div>
              {deposit.show && !deposit.paid && deposit.due > 0 && (
                <p className="text-sm font-medium">A deposit of {money(deposit.due)} is required to schedule the job.</p>
              )}
              <p className="text-xs text-muted-foreground">
                By signing you approve this estimate. Your name, signature, IP address, date, time and device information are recorded.
              </p>
              <Button className="w-full" onClick={submit} disabled={submitting}>
                {submitting ? "Submitting…" : "Approve estimate"}
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
