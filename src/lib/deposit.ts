/** Deposit math for estimates and invoices. Pure, shared by the editor, document view, share page and job form. */
export type DepositType = "percent" | "amount";

const num = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const round = (n: number) => Math.round(n * 100) / 100;

/** Deposit due now and balance due upon completion. The deposit never exceeds the total. */
export function computeDeposit(total: number, type: DepositType, value: number): { deposit: number; balance: number } {
  const t = Math.max(0, num(total));
  const raw = type === "percent" ? (t * num(value)) / 100 : num(value);
  const deposit = round(Math.min(t, Math.max(0, raw)));
  return { deposit, balance: round(t - deposit) };
}

export interface DepositDocFields {
  deposit_enabled: boolean;
  deposit_type: DepositType;
  deposit_value: number;
  deposit_paid: boolean;
  deposit_paid_at: string | null;
  deposit_payment_method: string | null;
  amount_paid: number;
}

/** Deposit fields of the linked job; a deposit recorded on the job counts as paid on the document. */
export interface JobDeposit {
  deposit_received?: boolean | null;
  deposit_amount?: number | null;
  deposit_date?: string | null;
  deposit_payment_method?: string | null;
}

export interface DepositSummary {
  /** Whether deposit lines should be shown at all. */
  show: boolean;
  /** "50%" for percent deposits, "" for fixed amounts. */
  label: string;
  /** Deposit requested by the document. */
  due: number;
  paid: boolean;
  paidAmount: number;
  paidAt: string | null;
  method: string | null;
  /** What is still owed: total minus everything paid so far, or total minus the requested deposit. */
  balance: number;
}

export function depositSummary(doc: DepositDocFields, total: number, job?: JobDeposit | null): DepositSummary {
  const { deposit: due } = computeDeposit(total, doc.deposit_type, doc.deposit_value);
  const jobPaid = !!job?.deposit_received;
  const paid = doc.deposit_paid || jobPaid;
  const jobAmount = jobPaid ? num(job?.deposit_amount) : 0;
  const paidAmount = !paid ? 0 : jobAmount > 0 ? jobAmount : num(doc.amount_paid) > 0 ? num(doc.amount_paid) : due;
  const settled = paid ? Math.max(num(doc.amount_paid), paidAmount) : due;
  return {
    show: doc.deposit_enabled || paid,
    label: doc.deposit_type === "percent" ? `${num(doc.deposit_value)}%` : "",
    due,
    paid,
    paidAmount: round(paidAmount),
    paidAt: doc.deposit_paid_at || (jobPaid ? job?.deposit_date || null : null),
    method: doc.deposit_payment_method || (jobPaid ? job?.deposit_payment_method || null : null),
    balance: round(Math.max(0, num(total) - settled)),
  };
}
