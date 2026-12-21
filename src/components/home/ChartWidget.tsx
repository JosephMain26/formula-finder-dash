import { PieLegend } from "@/components/charts/PieLegend";
import { useBelowLg } from "@/hooks/use-below-lg";
import { useMemo, useState } from "react";
import {
  BarChart, Bar, PieChart, Pie, LineChart, Line,
  XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid,
} from "recharts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Tables } from "@/integrations/supabase/types";
import { CHART_METRICS, type ChartMetric, type ChartSpec, type ChartType } from "@/lib/homeLayout";
import { cn } from "@/lib/utils";

type Job = Tables<"jobs">;

type MetricKey = ChartMetric;
const METRICS = CHART_METRICS;

const COLORS = ["var(--primary)", "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"];

const profit = (j: Job) =>
  Number(j.price || 0) - Number(j.cost || 0) - Number(j.parts || 0) - Number(j.cc_fee || 0);

function keyForJob(j: Job, metric: MetricKey): string | null {
  switch (metric) {
    case "popular_job": return j.job_type || "Unknown";
    case "jobs_per_tech":
    case "profit_per_tech": return j.tech_name || "Unassigned";
    case "jobs_per_marketer": return j.company_1 || j.company || "Unknown";
    case "payment_method": return j.payment || "Unspecified";
    case "revenue_per_day":
    case "profit_per_day": return j.job_date || null;
  }
}

function aggregate(jobs: Job[], metric: MetricKey): { name: string; value: number }[] {
  const map = new Map<string, number>();
  const isDate = metric === "revenue_per_day" || metric === "profit_per_day";

  jobs.forEach((j) => {
    const k = keyForJob(j, metric);
    if (!k) return;
    let v = 1;
    if (metric === "revenue_per_day") v = Number(j.price || 0);
    else if (metric === "profit_per_day" || metric === "profit_per_tech") v = profit(j);
    map.set(k, (map.get(k) || 0) + v);
  });

  const arr = [...map.entries()].map(([name, value]) => ({ name, value }));
  return isDate ? arr.sort((a, b) => a.name.localeCompare(b.name)) : arr.sort((a, b) => b.value - a.value).slice(0, 8);
}

function fmt(n: number | null | undefined) {
  return `$${Number(n || 0).toFixed(2)}`;
}

function DrillDialog({
  open, onOpenChange, metric, value, jobs,
}: {
  open: boolean; onOpenChange: (o: boolean) => void;
  metric: MetricKey | null; value: string | null; jobs: Job[];
}) {
  const matched = useMemo(() => {
    if (!metric || !value) return [];
    return jobs.filter((j) => keyForJob(j, metric) === value);
  }, [metric, value, jobs]);

  const label = metric ? METRICS.find((m) => m.key === metric)?.label : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-hidden flex flex-col w-[calc(100vw-1rem)] sm:w-[calc(100%-2rem)]">
        <DialogHeader>
          <DialogTitle>{label}: {value} ({matched.length} jobs)</DialogTitle>
        </DialogHeader>
        <div className="overflow-auto border rounded-md">
          <table className="w-full text-xs">
            <thead className="bg-muted sticky top-0">
              <tr>
                <th className="text-left p-2">Date</th>
                <th className="text-left p-2">Tech</th>
                <th className="text-left p-2">Marketer</th>
                <th className="text-left p-2">Job Type</th>
                <th className="text-left p-2">Payment</th>
                <th className="text-right p-2">Price</th>
                <th className="text-right p-2">Profit</th>
              </tr>
            </thead>
            <tbody>
              {matched.map((j) => (
                <tr key={j.id} className="border-t">
                  <td className="p-2">{j.job_date || "-"}</td>
                  <td className="p-2">{j.tech_name || "-"}</td>
                  <td className="p-2">{j.company_1 || j.company || "-"}</td>
                  <td className="p-2">{j.job_type || "-"}</td>
                  <td className="p-2">{j.payment || "-"}</td>
                  <td className="p-2 text-right">{fmt(j.price)}</td>
                  <td className="p-2 text-right">{fmt(profit(j))}</td>
                </tr>
              ))}
              {matched.length === 0 && (
                <tr><td colSpan={7} className="p-4 text-center text-muted-foreground">No matching jobs</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * One chart on the home page: pick the metric and the chart type in the card, click a bar,
 * slice or point to see the jobs behind it. The chart fills whatever size the card is given.
 */
export function ChartWidget({
  spec, jobs, onChange, customizing = false,
}: {
  spec: ChartSpec; jobs: Job[];
  onChange: (spec: ChartSpec) => void;
  /** Customize mode puts move and remove buttons over the top-right corner. */
  customizing?: boolean;
}) {
  const data = useMemo(() => aggregate(jobs, spec.metric), [jobs, spec.metric]);
  const [drill, setDrill] = useState<string | null>(null);
  const label = METRICS.find((m) => m.key === spec.metric)?.label || "";
  const onDrill = (value: unknown) => { if (!customizing && value != null && value !== "") setDrill(String(value)); };
  const belowLg = useBelowLg();

  return (
    <Card className="flex h-full min-h-0 flex-col gap-2 overflow-auto p-3 shadow-xs">
      <div className={cn("flex items-center gap-2", customizing && "pr-24")}>
        <Select value={spec.metric} onValueChange={(v) => onChange({ ...spec, metric: v as MetricKey })}>
          <SelectTrigger aria-label="Chart metric" className="h-8 min-w-0 flex-1 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            {METRICS.map((m) => <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={spec.type} onValueChange={(v) => onChange({ ...spec, type: v as ChartType })}>
          <SelectTrigger aria-label="Chart type" className="h-8 w-20 shrink-0 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="bar">Bar</SelectItem>
            <SelectItem value="pie">Pie</SelectItem>
            <SelectItem value="line">Line</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="text-xs text-muted-foreground">{label} · click to drill down</div>
      {data.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center text-xs text-muted-foreground">No data</div>
      ) : (
        <>
        <div className="min-h-[120px] flex-1">
        <ResponsiveContainer width="100%" height="100%">
          {spec.type === "pie" ? (
            <PieChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
              <Pie data={data} dataKey="value" nameKey="name" outerRadius={belowLg ? "90%" : "65%"} label={belowLg ? false : (e) => e.name}
                onClick={(d: any) => onDrill(d?.name)} className="cursor-pointer">
                {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          ) : spec.type === "line" ? (
            <LineChart data={data} onClick={(e: any) => onDrill(e?.activeLabel)}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Line type="monotone" dataKey="value" stroke={COLORS[0]} strokeWidth={2} className="cursor-pointer" />
            </LineChart>
          ) : (
            <BarChart data={data} onClick={(e: any) => onDrill(e?.activeLabel)}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="value" fill={COLORS[0]} className="cursor-pointer" />
            </BarChart>
          )}
        </ResponsiveContainer>
        </div>
        {belowLg && spec.type === "pie" && (
          <PieLegend
            data={data}
            colors={COLORS}
            format={(n) => (/revenue|profit/.test(spec.metric) ? `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : n.toLocaleString())}
          />
        )}
        </>
      )}
      <DrillDialog
        open={drill !== null}
        onOpenChange={(o) => { if (!o) setDrill(null); }}
        metric={spec.metric}
        value={drill}
        jobs={jobs}
      />
    </Card>
  );
}
