import { money } from "@/lib/billing";
import type { DepositSummary } from "@/lib/deposit";

/** Deposit rows for the totals block of an estimate/invoice (staff view, share page and print). */
export function DepositLines({ s }: { s: DepositSummary }) {
  if (!s.show) return null;
  return s.paid ? (
    <>
      <div className="flex justify-between gap-2">
        <span className="text-muted-foreground">Deposit paid{s.paidAt ? ` on ${s.paidAt}` : ""}</span>
        <span>-{money(s.paidAmount)}</span>
      </div>
      <div className="flex justify-between gap-2 font-medium"><span>Remaining balance</span><span>{money(s.balance)}</span></div>
    </>
  ) : (
    <>
      <div className="flex justify-between gap-2 font-medium">
        <span>Deposit due now{s.label ? ` (${s.label})` : ""}</span><span>{money(s.due)}</span>
      </div>
      <div className="flex justify-between gap-2">
        <span className="text-muted-foreground">Balance due upon completion</span><span>{money(s.balance)}</span>
      </div>
    </>
  );
}

/** Sender company block shown at the top of a document when a sender was chosen. */
export function SenderHeader({ d }: {
  d: { sender_name?: string | null; sender_phone?: string | null; sender_email?: string | null; sender_address?: string | null; sender_website?: string | null };
}) {
  if (!d.sender_name) return null;
  return (
    <div className="border-b pb-3">
      <div className="text-base font-semibold">{d.sender_name}</div>
      <div className="text-xs text-muted-foreground space-y-0.5">
        {d.sender_address && <div>{d.sender_address}</div>}
        {(d.sender_phone || d.sender_email) && <div>{[d.sender_phone, d.sender_email].filter(Boolean).join(" · ")}</div>}
        {d.sender_website && <div>{d.sender_website}</div>}
      </div>
    </div>
  );
}
