import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/StatusBadge";
import { jobCity } from "@/lib/addressParts";
import type { Tables } from "@/integrations/supabase/types";

type Job = Tables<"jobs">;

const isDone = (j: Job) => (j.status || "").toLowerCase() === "completed";

/** Today's jobs with time, type, city and status, plus how many are done. */
export function TodayWidget({ jobs }: { jobs: Job[] }) {
  const sorted = [...jobs].sort((a, b) => (a.job_time || "99").localeCompare(b.job_time || "99"));
  const done = jobs.filter(isDone).length;
  const pct = jobs.length ? Math.round((done / jobs.length) * 100) : 0;

  return (
    <Card className="flex h-full min-h-0 flex-col overflow-hidden shadow-xs">
      <div className="space-y-2 p-4 pb-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold">Today</h2>
          <span className="text-xs text-muted-foreground">{done} of {jobs.length} completed</span>
        </div>
        <div
          role="progressbar" aria-label="Jobs completed today" aria-valuemin={0} aria-valuemax={jobs.length} aria-valuenow={done}
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-brand-gradient transition-[width]" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
        {sorted.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No jobs scheduled for today.</p>
        ) : (
          <ul className="divide-y">
            {sorted.map((j) => (
              <li key={j.id} className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-3 py-2.5 text-sm">
                <span className="tabular-nums text-muted-foreground">{j.job_time ? j.job_time.slice(0, 5) : "—"}</span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{j.job_type || "Job"}</span>
                  <span className="block truncate text-xs text-muted-foreground">{jobCity(j) || "No city"}</span>
                </span>
                <StatusBadge status={j.status} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
