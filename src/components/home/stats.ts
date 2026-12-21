import {
  Briefcase, CheckCircle2, ClipboardList, DollarSign, FileQuestion, HandCoins, ListOrdered, Megaphone,
  Package, Star, TrendingUp, Trophy, Users, Wallet, Wrench, type LucideIcon,
} from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";
import type { StatKey } from "@/lib/homeLayout";
import { summarizeByTech } from "@/lib/techReport";
import { isOpenJob, isQuoteJob } from "@/lib/quotes";

type Job = Tables<"jobs">;

export type StatValue = { value: string; sub?: string; icon: LucideIcon };

const fmt = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const sum = (jobs: Job[], pick: (j: Job) => number | null | undefined) => jobs.reduce((s, j) => s + (Number(pick(j)) || 0), 0);

function topCount(items: (string | null | undefined)[]): { name: string; count: number }[] {
  const map = new Map<string, number>();
  for (const it of items) {
    if (!it) continue;
    map.set(it, (map.get(it) || 0) + 1);
  }
  return [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

/** A technician's completed-job earnings and what is still owed, from the same sums as Tech Reports. */
function techMoney(jobs: Job[]) {
  const rows = summarizeByTech(jobs, { statuses: ["Completed"] });
  return {
    earned: rows.reduce((s, r) => s + r.techCut, 0),
    net: rows.reduce((s, r) => s + r.netBalance, 0),
  };
}

/**
 * One home-page number.
 * `jobs` are the jobs for the selected range and filters; `allJobs` every job the person can see
 * (open jobs and quotes are not tied to a date range); `quotesDue` the quotes whose follow-up is due.
 */
export function computeStat(key: StatKey, jobs: Job[], allJobs: Job[], quotesDue: number): StatValue {
  switch (key) {
    case "total_revenue":
      return { value: fmt(sum(jobs, (j) => j.price)), icon: DollarSign };
    case "jobs_done":
      return { value: String(jobs.filter((j) => (j.status || "").toLowerCase() === "completed").length), icon: CheckCircle2 };
    case "total_jobs":
      return { value: String(jobs.length), icon: Briefcase };
    case "marketer_total":
      return { value: fmt(sum(jobs, (j) => j.total_marketer)), icon: Megaphone };
    case "office_total":
      return { value: fmt(sum(jobs, (j) => j.total_office)), icon: Users };
    case "tech_total":
      return { value: fmt(sum(jobs, (j) => j.total_tech)), icon: Wrench };
    case "avg_job_revenue":
      return { value: jobs.length ? fmt(sum(jobs, (j) => j.price) / jobs.length) : fmt(0), icon: TrendingUp };
    case "marketer_parts":
      return { value: fmt(sum(jobs, (j) => j.co_parts)), icon: Package };
    case "office_parts":
      return { value: fmt(sum(jobs, (j) => j.office_parts)), icon: Package };
    case "tech_parts":
      return { value: fmt(sum(jobs, (j) => j.parts)), icon: Package };
    case "best_tech": {
      const top = topCount(jobs.map((j) => j.tech_name))[0];
      return { value: top?.name || "—", ...(top ? { sub: `${top.count} jobs` } : {}), icon: Trophy };
    }
    case "best_marketer": {
      const top = topCount(jobs.map((j) => j.company_1 || j.company))[0];
      return { value: top?.name || "—", ...(top ? { sub: `${top.count} jobs` } : {}), icon: Star };
    }
    case "top_job_types": {
      const top = topCount(jobs.map((j) => j.job_type)).slice(0, 3);
      return {
        value: top[0]?.name || "—",
        ...(top.length ? { sub: top.map((t) => `${t.name} (${t.count})`).join(", ") } : {}),
        icon: ListOrdered,
      };
    }
    case "open_jobs":
      return { value: String(allJobs.filter(isOpenJob).length), sub: "Tap to view", icon: ClipboardList };
    case "quotes_given":
      return {
        value: String(allJobs.filter(isQuoteJob).length),
        sub: quotesDue > 0 ? `${quotesDue} follow-up due` : "No follow-ups due",
        icon: FileQuestion,
      };
    case "my_earned":
      return { value: fmt(techMoney(jobs).earned), sub: "Completed jobs", icon: Wallet };
    case "my_owed": {
      const { net } = techMoney(jobs);
      if (Math.abs(net) < 0.005) return { value: fmt(0), sub: "Settled", icon: HandCoins };
      // net > 0: the technician holds more customer money than their share.
      return net < 0
        ? { value: fmt(-net), sub: "The office owes you", icon: HandCoins }
        : { value: fmt(0), sub: `You owe the office ${fmt(net)}`, icon: HandCoins };
    }
  }
}
