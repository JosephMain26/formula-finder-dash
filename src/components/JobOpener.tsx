import { useCallback, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { JobDialog } from "@/components/AddJobDialog";
import { JOBS_CHANGED_EVENT } from "@/lib/appEvents";

type Job = Tables<"jobs">;

/**
 * Opens one job by id in the existing job window. Used by the bell and by notification taps (/?job=…).
 * Render `dialog` outside any popover so it stays open when the popover closes.
 */
export function useJobOpener() {
  const [job, setJob] = useState<Job | null>(null);

  const openJob = useCallback(async (jobId: string) => {
    try {
      const { data, error } = await supabase.from("jobs").select("*").eq("id", jobId).maybeSingle();
      if (error || !data) {
        toast.error("This job is no longer available");
        return;
      }
      setJob(data as Job);
    } catch {
      toast.error("This job is no longer available");
    }
  }, []);

  const dialog = job ? (
    <JobDialog
      job={job}
      open
      onOpenChange={(o) => !o && setJob(null)}
      onJobSaved={() => {
        setJob(null);
        window.dispatchEvent(new Event(JOBS_CHANGED_EVENT));
      }}
      trigger={<span />}
    />
  ) : null;

  return { openJob, dialog };
}
