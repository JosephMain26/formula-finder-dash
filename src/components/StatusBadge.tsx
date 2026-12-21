import { useEffect, useState } from "react";
import { loadStatuses, statusBadgeClass, type StatusDef, STATUS_COLORS } from "@/lib/jobSchema";
import { STATUS_TONE_CLASS, statusTone } from "@/lib/statusTone";
import { cn } from "@/lib/utils";

let cached: StatusDef[] | null = null;
const subs = new Set<(s: StatusDef[]) => void>();

export async function refreshStatusesCache() {
  cached = await loadStatuses();
  subs.forEach((cb) => cb(cached!));
  return cached;
}

export function useStatuses(): StatusDef[] {
  const [statuses, setStatuses] = useState<StatusDef[]>(cached || []);
  useEffect(() => {
    if (!cached) refreshStatusesCache().then(setStatuses);
    else setStatuses(cached);
    const cb = (s: StatusDef[]) => setStatuses(s);
    subs.add(cb);
    return () => { subs.delete(cb); };
  }, []);
  return statuses;
}

/**
 * A fully rounded status pill. Branded statuses (New, Scheduled, In progress, Completed, Paid,
 * Pending, Overdue, Cancelled) always use the brand tone; anything else keeps `fallbackClass`.
 */
export function StatusPill({ status, fallbackClass, className }: {
  status: string; fallbackClass?: string | undefined; className?: string;
}) {
  const tone = statusTone(status);
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold",
        tone ? STATUS_TONE_CLASS[tone] : fallbackClass ?? STATUS_COLORS.gray,
        className,
      )}
    >
      {status}
    </span>
  );
}

export function StatusBadge({ status }: { status: string | null | undefined }) {
  const statuses = useStatuses();
  if (!status) return null;
  const cls = statuses.length ? statusBadgeClass(status, statuses) : STATUS_COLORS.gray;
  return <StatusPill status={status} fallbackClass={cls} />;
}
