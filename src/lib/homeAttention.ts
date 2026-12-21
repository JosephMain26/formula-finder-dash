/** "Needs attention" on the home page and the matching filters on Billing. Pure. */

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
  if (key === "overdue") return doc.kind === "invoice" && doc.status !== "paid" && !!doc.due_date && doc.due_date < today;
  if (!doc.deposit_enabled || doc.deposit_paid) return false;
  if (doc.job_id && jobsWithDeposit.has(doc.job_id)) return false;
  // Drafts and declined estimates ask for nothing yet; an invoiced estimate hands its deposit to the invoice.
  return !["draft", "declined", "invoiced", "paid"].includes(doc.status);
}

export function attentionCounts(docs: AttentionDoc[], today: string, jobsWithDeposit: ReadonlySet<string> = new Set()): Record<AttentionKey, number> {
  const count = (key: AttentionKey) => docs.filter((d) => needsAttention(d, key, today, jobsWithDeposit)).length;
  return { awaiting: count("awaiting"), overdue: count("overdue"), deposit: count("deposit") };
}
