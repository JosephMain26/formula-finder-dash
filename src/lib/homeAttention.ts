/** "Needs attention" on the home page and the matching filters on Billing. Pure. */
import { paymentStatus } from "@/lib/invoicePayments";

export type AttentionKey = "awaiting" | "overdue" | "deposit";

export const ATTENTION_LABELS: Record<AttentionKey, string> = {
  awaiting: "Estimates waiting for signature",
  overdue: "Overdue invoices",
  deposit: "Deposits to collect",
};

export type AttentionDoc = {
  kind: string;
  status: string;
  due_date: string | null;
  deposit_enabled: boolean;
  deposit_paid: boolean;
  job_id: string | null;
  /** Amount still owed on an invoice; when unknown, an invoice not marked paid counts as owing. */
  balance?: number;
};

/** Which Billing tab a filter belongs to; deposits can sit on either kind. */
export function attentionKind(key: AttentionKey): "estimate" | "invoice" | null {
  return key === "awaiting" ? "estimate" : key === "overdue" ? "invoice" : null;
}

/**
 * Whether a document needs the given attention today.
 * `jobsWithDeposit` holds the ids of jobs whose deposit was already received (that counts as paid).
 */
export function needsAttention(doc: AttentionDoc, key: AttentionKey, today: string, jobsWithDeposit: ReadonlySet<string> = new Set()): boolean {
  if (key === "awaiting") return doc.kind === "estimate" && doc.status === "sent";
  // Same rule as the "Payment Overdue" pill: balance > 0 and the due date has passed.
  if (key === "overdue") {
    const balance = doc.balance ?? (doc.status === "paid" ? 0 : 1);
    return paymentStatus(doc, { paid: 0, balance }, today) === "Payment Overdue";
  }
  if (!doc.deposit_enabled || doc.deposit_paid) return false;
  if (doc.job_id && jobsWithDeposit.has(doc.job_id)) return false;
  // Drafts and declined estimates ask for nothing yet; an invoiced estimate hands its deposit to the invoice.
  return !["draft", "declined", "invoiced", "paid"].includes(doc.status);
}

export function attentionCounts(docs: AttentionDoc[], today: string, jobsWithDeposit: ReadonlySet<string> = new Set()): Record<AttentionKey, number> {
  const count = (key: AttentionKey) => docs.filter((d) => needsAttention(d, key, today, jobsWithDeposit)).length;
  return { awaiting: count("awaiting"), overdue: count("overdue"), deposit: count("deposit") };
}
