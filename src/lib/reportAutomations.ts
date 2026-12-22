import { supabase } from "@/integrations/supabase/client";
import type { ReportSpec } from "@/lib/reportSpec";

export type AutomationFreq = "daily" | "weekly" | "monthly";

export type AutomationSchedule = {
  freq: AutomationFreq;
  weekday?: number; // 0=Sun..6=Sat (weekly)
  monthDay?: number; // 1..31 (monthly)
  time: string; // "HH:MM"
  tz?: string; // IANA timezone, e.g. "America/New_York"; falls back to UTC
};

/** "jobs" = the custom report builder output; "tech" = per-technician statements. */
export type AutomationKind = "jobs" | "tech";

export type AutomationRecipients = {
  roles: string[];
  marketers: string[];
  emails: string[];
  perMarketer: boolean;
  /** When perMarketer is on, also email each marketer their own report at their contact email. */
  sendToMarketer?: boolean;
  /** When perMarketer is on, skip marketers with no rows or a $0 balance for the report period. Default false. */
  onlyWithBalance?: boolean;
  /** Kind of report this automation sends. Stored in the recipients jsonb so no schema change is needed. */
  kind?: AutomationKind;
  /** Technician names to include ("tech" kind). Empty = every technician with jobs. */
  techs?: string[];
  /** Selected technician statement columns ("tech" kind). */
  techColumns?: string[];
  /** Also email each technician their own statement at their linked account email. */
  sendToTech?: boolean;
};

export type ReportAutomation = {
  id: string;
  name: string;
  enabled: boolean;
  template: ReportSpec;
  schedule: AutomationSchedule;
  recipients: AutomationRecipients;
  last_run_at: string | null;
  created_at?: string;
  updated_at?: string;
};

export async function loadAutomations(): Promise<ReportAutomation[]> {
  const { data, error } = await (supabase as any)
    .from("report_automations")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []) as ReportAutomation[];
}

export async function upsertAutomation(a: Partial<ReportAutomation> & { name: string }) {
  const payload: any = {
    name: a.name,
    enabled: a.enabled ?? true,
    template: a.template ?? {},
    schedule: a.schedule ?? {},
    recipients: a.recipients ?? {},
  };
  if (a.id) payload.id = a.id;
  const { data, error } = await (supabase as any)
    .from("report_automations")
    .upsert(payload)
    .select()
    .maybeSingle();
  if (error) throw error;
  return data as ReportAutomation;
}

export async function deleteAutomation(id: string) {
  const { error } = await (supabase as any).from("report_automations").delete().eq("id", id);
  if (error) throw error;
}
