import { useEffect, useState } from "react";
import { Bell, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { loadAlerts, markAllAlertsRead, markAlertRead, type AppAlert } from "@/lib/automations";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { JobDialog } from "@/components/AddJobDialog";
import { JOBS_CHANGED_EVENT } from "@/lib/appEvents";

type Job = Tables<"jobs">;

/** `sidebar` renders the trigger as a labelled row for the desktop sidebar; the alerts list is the same. */
export function AlertsBell({ variant = "icon" }: { variant?: "icon" | "sidebar" }) {
  const [alerts, setAlerts] = useState<AppAlert[]>([]);
  const [open, setOpen] = useState(false);
  const [editJob, setEditJob] = useState<Job | null>(null);

  async function refresh() {
    try {
      setAlerts(await loadAlerts(30));
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 120_000);
    return () => clearInterval(t);
  }, []);

  const unread = alerts.filter((a) => !a.read_at).length;

  async function openAlert(a: AppAlert) {
    if (!a.job_id) {
      if (!a.read_at) {
        await markAlertRead(a.id);
        refresh();
      }
      return;
    }

    setOpen(false);
    if (!a.read_at) {
      try {
        await markAlertRead(a.id);
      } catch {
        // A failed read update must not prevent the job from opening.
      }
      refresh();
    }

    try {
      const { data, error } = await supabase.from("jobs").select("*").eq("id", a.job_id).maybeSingle();
      if (error || !data) {
        toast.error("This job is no longer available");
        return;
      }
      setEditJob(data as Job);
    } catch {
      toast.error("This job is no longer available");
    }
  }

  return (
    <>
      <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) refresh(); }}>
      <PopoverTrigger asChild>
        {variant === "sidebar" ? (
          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium opacity-[0.72] transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            <Bell className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate text-left">Notifications</span>
            {unread > 0 && (
              <span className="rounded-full bg-sidebar-primary px-1.5 text-[11px] font-semibold leading-5 text-sidebar-primary-foreground">{unread}</span>
            )}
          </button>
        ) : (
          <Button
            variant="outline"
            size="icon"
            className="relative size-11 shrink-0"
            aria-label={unread > 0 ? `Notifications (${unread} unread)` : "Notifications"}
            title="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unread > 0 && (
              <Badge className="absolute -top-1 -right-1 h-4 min-w-4 px-1 text-[10px] justify-center">
                {unread}
              </Badge>
            )}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" side={variant === "sidebar" ? "right" : "bottom"} className="w-80 max-w-[calc(100vw_-_1.5rem)] p-0">
        <div className="flex items-center justify-between px-3 py-2 border-b">
          <span className="text-sm font-semibold">Alerts</span>
          {unread > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={async () => { await markAllAlertsRead(); refresh(); }}
            >
              Mark all read
            </Button>
          )}
        </div>
        <div className="max-h-80 overflow-auto divide-y">
          {alerts.length === 0 && (
            <p className="p-3 text-sm text-muted-foreground">No alerts.</p>
          )}
          {alerts.map((a) => (
            <button
              key={a.id}
              className={`relative w-full text-left p-3 hover:bg-muted/50 ${a.job_id ? "pr-8" : ""} ${a.read_at ? "opacity-60" : ""}`}
              onClick={() => { void openAlert(a); }}
            >
              <p className="text-sm font-medium">{a.title}</p>
              {a.body && <p className="text-xs text-muted-foreground whitespace-pre-wrap">{a.body}</p>}
              <p className="text-[10px] text-muted-foreground mt-1">
                {new Date(a.created_at).toLocaleString()}
              </p>
              {a.job_id && <ChevronRight className="absolute right-2 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </PopoverContent>
      </Popover>
      {editJob && (
        <JobDialog
          job={editJob}
          open
          onOpenChange={(o) => !o && setEditJob(null)}
          onJobSaved={() => {
            setEditJob(null);
            window.dispatchEvent(new Event(JOBS_CHANGED_EVENT));
          }}
          trigger={<span />}
        />
      )}
    </>
  );
}
