/** Payments recorded on an invoice: what is paid, what is still owed and the payment status. Pure. */
import { depositSummary, type DepositDocFields, type JobDeposit } from "@/lib/deposit";

export interface InvoicePayment {
  id: string;
  amount: number;
  method: string | null;
  paid_at: string;
  check_no?: string | null;
  note?: string | null;
  created_at?: string | null;
  /** Name of the person who recorded it (staff views only). */
  collected_by_name?: string | null;
}

export type PaymentStatus = "Paid" | "Payment Overdue" | "Partially paid" | "Payment Due";
export const PAYMENT_STATUSES: PaymentStatus[] = ["Payment Due", "Partially paid", "Payment Overdue", "Paid"];

const num = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const round = (n: number) => Math.round(n * 100) / 100;

export function paymentsTotal(payments: { amount: number }[]): number {
  return round(payments.reduce((sum, p) => sum + num(p.amount), 0));
}

export interface InvoiceBalance {
  /** Paid before or outside the payment list: deposits and amounts entered directly on the invoice. */
  earlier: number;
  /** Sum of the recorded payments. */
  payments: number;
  paid: number;
  balance: number;
}

/**
 * `doc.amount_paid` holds the recorded payments plus anything paid earlier. A deposit received on
 * the linked job counts as before, even when the invoice itself never stored it.
 */
export function invoiceBalance(doc: DepositDocFields, total: number, recorded: number, job?: JobDeposit | null): InvoiceBalance {
  const t = Math.max(0, num(total));
  const payments = round(Math.max(0, num(recorded)));
  const base = round(Math.max(0, num(doc.amount_paid) - payments));
  const dep = depositSummary({ ...doc, amount_paid: base }, t, job);
  const earlier = round(Math.min(t, dep.paid ? Math.max(base, dep.paidAmount) : base));
  const paid = round(Math.min(t, earlier + payments));
  return { earlier, payments, paid, balance: round(Math.max(0, t - earlier - payments)) };
}

/** The pill shown for an invoice, or null when the document keeps its own status (estimates, drafts, void). */
export function paymentStatus(
  doc: { kind: string; status: string; due_date: string | null },
  b: Pick<InvoiceBalance, "paid" | "balance">,
  today: string,
): PaymentStatus | null {
  if (doc.kind !== "invoice" || ["draft", "void"].includes((doc.status || "").toLowerCase())) return null;
  if (b.balance <= 0) return "Paid";
  if (doc.due_date && doc.due_date < today) return "Payment Overdue";
  return b.paid > 0 ? "Partially paid" : "Payment Due";
}

/** The most recent payment (by date, then by when it was entered). */
export function latestPayment<T extends InvoicePayment>(payments: T[]): T | null {
  return [...payments].sort((a, b) =>
    (b.paid_at || "").localeCompare(a.paid_at || "") || (b.created_at || "").localeCompare(a.created_at || ""))[0] ?? null;
}

/** "2026-12-27 · Check #1042" */
export function paymentLabel(p: Pick<InvoicePayment, "paid_at" | "method" | "check_no">): string {
  const type = [p.method || "", p.check_no ? `#${p.check_no}` : ""].filter(Boolean).join(" ");
  return [p.paid_at, type].filter(Boolean).join(" · ");
}
