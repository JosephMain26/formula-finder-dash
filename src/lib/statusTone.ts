/** Brand colours for status pills: the same five tones for jobs, estimates, invoices and expenses. */
export type StatusTone = "new" | "progress" | "done" | "pending" | "danger";

export const STATUS_TONE_CLASS: Record<StatusTone, string> = {
  new: "status-new",
  progress: "status-progress",
  done: "status-done",
  pending: "status-pending",
  danger: "status-danger",
};

const TONES: Record<string, StatusTone> = {
  new: "new",
  scheduled: "new",
  "in progress": "progress",
  completed: "done",
  complete: "done",
  paid: "done",
  "payment due": "new",
  "partially paid": "pending",
  "payment overdue": "danger",
  pending: "pending",
  overdue: "danger",
  cancelled: "danger",
  canceled: "danger",
};

/** The brand tone for a status name, or null when the name is not one of the branded ones. */
export function statusTone(status: string | null | undefined): StatusTone | null {
  const key = (status ?? "").trim().toLowerCase().replace(/[-_\s]+/g, " ");
  return TONES[key] ?? null;
}
