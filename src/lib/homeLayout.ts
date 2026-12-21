/**
 * Home page layout: which widgets a person may use, the default layout, and the pure
 * operations customize mode and saved views apply. No React, no data access.
 */

export const HOME_COLS = 12;
export const MIN_WIDGET_H = 96;
export const MAX_WIDGET_H = 1600;

export type StatKey =
  | "total_revenue" | "jobs_done" | "tech_total" | "marketer_total"
  | "total_jobs" | "office_total" | "avg_job_revenue"
  | "marketer_parts" | "office_parts" | "tech_parts"
  | "best_tech" | "best_marketer" | "top_job_types"
  | "open_jobs" | "quotes_given"
  | "my_earned" | "my_owed";

export type PanelKey = "today" | "attention" | "jobs";
/** A chart can be placed many times, so each one carries its own id. */
export type ChartId = `chart:${string}`;
export type WidgetId = `stat:${StatKey}` | PanelKey | ChartId;

export const CHART_METRICS = [
  { key: "popular_job", label: "Most popular job" },
  { key: "jobs_per_tech", label: "Most jobs / tech" },
  { key: "revenue_per_day", label: "Revenue / day" },
  { key: "jobs_per_marketer", label: "Most jobs / marketer" },
  { key: "profit_per_day", label: "Profit per day" },
  { key: "payment_method", label: "Payment method / jobs" },
  { key: "profit_per_tech", label: "Most profit / tech" },
] as const;
export const CHART_TYPES = ["bar", "pie", "line"] as const;

export type ChartMetric = (typeof CHART_METRICS)[number]["key"];
export type ChartType = (typeof CHART_TYPES)[number];
/** What one chart widget shows. */
export type ChartSpec = { metric: ChartMetric; type: ChartType };

export const DEFAULT_CHART: ChartSpec = { metric: "popular_job", type: "bar" };
export const MAX_CHARTS = 12;

/**
 * One placed widget: width in grid columns (of 12) and height in px (null = as tall as its
 * content). Chart widgets also carry what they show.
 */
export type WidgetLayout = { id: WidgetId; w: number; h: number | null; chart?: ChartSpec };

export type HomeFilters = {
  search: string;
  status: string;
  tech: string;
  company: string;
  jobType: string;
  paid: string;
  sortBy: string;
  dateRange: { from: string; to: string } | null;
};

/** What a saved view remembers. */
export type HomeViewConfig = {
  widgets: WidgetLayout[];
  filters: HomeFilters;
  columns: string[] | null;
};

export const EMPTY_FILTERS: HomeFilters = {
  search: "", status: "", tech: "", company: "", jobType: "", paid: "", sortBy: "job_date_desc", dateRange: null,
};

export type HomeAudience = "tech" | "staff";

type WidgetSpec = {
  label: string;
  /** Size a newly added widget gets. */
  w: number;
  h: number | null;
  minW: number;
  /** Smallest height in px; MIN_WIDGET_H when not set. */
  minH?: number;
  audiences: HomeAudience[];
};
type WidgetDef = WidgetSpec & { id: Exclude<WidgetId, ChartId> };

const STAFF: HomeAudience[] = ["staff"];
const BOTH: HomeAudience[] = ["staff", "tech"];
const TECH: HomeAudience[] = ["tech"];
const STAT_H = 112;

const stat = (key: StatKey, label: string, audiences: HomeAudience[]): WidgetDef =>
  ({ id: `stat:${key}`, label, w: 3, h: STAT_H, minW: 2, audiences });

/**
 * Every widget, in picker order. Technicians only ever get widgets built from their own jobs:
 * no company revenue, office or marketer totals, and nothing about other technicians.
 */
export const WIDGETS: WidgetDef[] = [
  stat("total_revenue", "Revenue", STAFF),
  stat("jobs_done", "Jobs done", BOTH),
  stat("tech_total", "Owed to techs", STAFF),
  stat("marketer_total", "Owed to marketers", STAFF),
  stat("my_earned", "My earnings", TECH),
  stat("my_owed", "Owed to me", TECH),
  stat("total_jobs", "Total Jobs", BOTH),
  stat("office_total", "Office Total", STAFF),
  stat("avg_job_revenue", "Average Job Revenue", STAFF),
  stat("marketer_parts", "Marketer Parts", STAFF),
  stat("office_parts", "Office Parts", STAFF),
  stat("tech_parts", "Tech Parts", STAFF),
  stat("best_tech", "Best Closing Tech", STAFF),
  stat("best_marketer", "Best Marketer", STAFF),
  stat("top_job_types", "Top 3 Job Types", BOTH),
  stat("open_jobs", "Open jobs", BOTH),
  stat("quotes_given", "Quotes given", BOTH),
  { id: "today", label: "Today", w: 7, h: 340, minW: 3, audiences: BOTH },
  { id: "attention", label: "Needs attention", w: 5, h: 340, minW: 3, audiences: BOTH },
  { id: "jobs", label: "Jobs table", w: 12, h: null, minW: 6, audiences: BOTH },
];

/**
 * A chart: added from the picker as many times as wanted, each with its own metric and type.
 * Charts are drawn from company-wide numbers, so technicians never get them. A chart fills its
 * card, so it always has a height.
 */
export const CHART_WIDGET: WidgetSpec = { label: "Chart", w: 4, h: 300, minW: 3, minH: 200, audiences: STAFF };

const BY_ID = new Map<string, WidgetDef>(WIDGETS.map((d) => [d.id, d]));
const CHART_ID = /^chart:[A-Za-z0-9_-]{1,64}$/;

export function isChartWidget(id: string): id is ChartId {
  return CHART_ID.test(id);
}

export function widgetDef(id: string): WidgetSpec | undefined {
  return isChartWidget(id) ? CHART_WIDGET : BY_ID.get(id);
}

export function canUseCharts(audience: HomeAudience): boolean {
  return CHART_WIDGET.audiences.includes(audience);
}

const minH = (def: WidgetSpec) => def.minH ?? MIN_WIDGET_H;

export function sanitizeChartSpec(raw: unknown): ChartSpec {
  const rec = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const metric = CHART_METRICS.find((m) => m.key === rec["metric"])?.key ?? DEFAULT_CHART.metric;
  const type = CHART_TYPES.find((t) => t === rec["type"]) ?? DEFAULT_CHART.type;
  return { metric, type };
}

/** The three charts the old combined Analytics widget showed until a person changed them. */
const LEGACY_DEFAULT_CHARTS: ChartSpec[] = [
  { metric: "revenue_per_day", type: "line" },
  { metric: "popular_job", type: "pie" },
  { metric: "jobs_per_tech", type: "bar" },
];
const LEGACY_ANALYTICS = "analytics";

/**
 * The charts the old combined Analytics widget held for one person (it kept them in that
 * person's preferences, not in the layout). Nothing stored means its three standard charts.
 */
export function legacyChartSpecs(raw: unknown): ChartSpec[] {
  if (!Array.isArray(raw)) return LEGACY_DEFAULT_CHARTS;
  return raw.filter((c) => c && typeof c === "object").map(sanitizeChartSpec);
}

export function isStatWidget(id: string): id is `stat:${StatKey}` {
  return id.startsWith("stat:");
}

export function statKeyOf(id: WidgetId): StatKey | null {
  return isStatWidget(id) ? (id.slice(5) as StatKey) : null;
}

/** Widgets one audience is allowed to place. */
export function allowedWidgets(audience: HomeAudience): WidgetDef[] {
  return WIDGETS.filter((d) => d.audiences.includes(audience));
}

const place = (id: Exclude<WidgetId, ChartId>, over: Partial<WidgetLayout> = {}): WidgetLayout => {
  const d = BY_ID.get(id)!;
  return { id, w: d.w, h: d.h, ...over };
};

export function defaultWidgets(audience: HomeAudience): WidgetLayout[] {
  if (audience === "tech") {
    return [
      place("stat:my_earned"), place("stat:my_owed"), place("stat:total_jobs"), place("stat:jobs_done"),
      place("today", { w: 12 }), place("jobs"),
    ];
  }
  return [
    place("stat:total_revenue"), place("stat:jobs_done"), place("stat:tech_total"), place("stat:marketer_total"),
    place("today"), place("attention"), place("jobs"),
  ];
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/**
 * Makes any stored layout safe to render for one audience: unknown or disallowed widgets are
 * dropped (so a view built by an admin never shows a technician company numbers), duplicates
 * removed and sizes clamped. An empty or invalid layout falls back to the default.
 *
 * A layout from before charts were their own widgets holds one combined "analytics" widget:
 * it becomes one chart widget per chart in `legacyCharts` (see legacyChartSpecs), in its place.
 */
export function sanitizeWidgets(raw: unknown, audience: HomeAudience, legacyCharts?: unknown): WidgetLayout[] {
  if (!Array.isArray(raw)) return defaultWidgets(audience);
  const seen = new Set<string>();
  const out: WidgetLayout[] = [];
  let charts = 0;
  let migrated = false;
  const sizeOf = (def: WidgetSpec, rec: Record<string, unknown>) => {
    const w = Number(rec["w"]);
    const h = rec["h"];
    return {
      w: Number.isFinite(w) ? clamp(Math.round(w), def.minW, HOME_COLS) : def.w,
      h: typeof h === "number" && Number.isFinite(h) ? clamp(Math.round(h), minH(def), MAX_WIDGET_H) : null,
    };
  };
  const pushChart = (id: ChartId, w: number, h: number | null, chart: ChartSpec) => {
    if (seen.has(id) || charts >= MAX_CHARTS) return;
    seen.add(id);
    charts += 1;
    out.push({ id, w, h: h ?? CHART_WIDGET.h, chart });
  };
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const id = rec["id"];
    if (typeof id !== "string" || seen.has(id)) continue;
    if (id === LEGACY_ANALYTICS) {
      seen.add(id);
      migrated = true;
      if (!canUseCharts(audience)) continue;
      const specs = legacyChartSpecs(legacyCharts);
      const size = sizeOf(CHART_WIDGET, rec);
      // The charts were stacked inside the one widget, so they share its height.
      const h = size.h === null ? null : clamp(Math.round(size.h / Math.max(1, specs.length)), minH(CHART_WIDGET), MAX_WIDGET_H);
      specs.forEach((spec, i) => pushChart(`chart:a${i + 1}`, size.w, h, spec));
      continue;
    }
    if (isChartWidget(id)) {
      if (!canUseCharts(audience)) continue;
      const size = sizeOf(CHART_WIDGET, rec);
      pushChart(id, size.w, size.h, sanitizeChartSpec(rec["chart"]));
      continue;
    }
    const def = BY_ID.get(id);
    if (!def || !def.audiences.includes(audience)) continue;
    seen.add(id);
    out.push({ id: def.id, ...sizeOf(def, rec) });
  }
  // An Analytics widget whose charts had all been removed leaves an intentionally empty spot.
  return out.length > 0 || migrated ? out : defaultWidgets(audience);
}

export function sanitizeFilters(raw: unknown): HomeFilters {
  const rec = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const str = (k: keyof HomeFilters, fallback = "") => (typeof rec[k] === "string" ? (rec[k] as string) : fallback);
  const dr = rec["dateRange"] as { from?: unknown; to?: unknown } | null | undefined;
  return {
    search: str("search"), status: str("status"), tech: str("tech"), company: str("company"),
    jobType: str("jobType"), paid: str("paid"), sortBy: str("sortBy", EMPTY_FILTERS.sortBy),
    dateRange: dr && typeof dr.from === "string" && typeof dr.to === "string" ? { from: dr.from, to: dr.to } : null,
  };
}

/**
 * Technicians have no technician filter on screen (they only have their own jobs), so a stored
 * one, from a team view or from earlier wider access, must never apply: they could not clear it.
 */
export function filtersFor(filters: HomeFilters, audience: HomeAudience): HomeFilters {
  return audience === "tech" && filters.tech ? { ...filters, tech: "" } : filters;
}

/** A stored view made safe for the person opening it. */
export function sanitizeViewConfig(raw: unknown, audience: HomeAudience, legacyCharts?: unknown): HomeViewConfig {
  const rec = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const cols = rec["columns"];
  return {
    widgets: sanitizeWidgets(rec["widgets"], audience, legacyCharts),
    filters: filtersFor(sanitizeFilters(rec["filters"]), audience),
    columns: Array.isArray(cols) ? cols.filter((c): c is string => typeof c === "string") : null,
  };
}

/** Adds one more chart at the end; `id` is a fresh chart id. */
export function addChart(
  widgets: WidgetLayout[], id: ChartId, audience: HomeAudience, chart: ChartSpec = DEFAULT_CHART,
): WidgetLayout[] {
  if (!isChartWidget(id) || !canUseCharts(audience) || widgets.some((w) => w.id === id)) return widgets;
  if (widgets.filter((w) => isChartWidget(w.id)).length >= MAX_CHARTS) return widgets;
  return [...widgets, { id, w: CHART_WIDGET.w, h: CHART_WIDGET.h, chart }];
}

/** Changes what one chart widget shows. */
export function setChart(widgets: WidgetLayout[], id: WidgetId, chart: ChartSpec): WidgetLayout[] {
  if (!isChartWidget(id)) return widgets;
  return widgets.map((item) => (item.id === id ? { ...item, chart: sanitizeChartSpec(chart) } : item));
}

export function addWidget(widgets: WidgetLayout[], id: Exclude<WidgetId, ChartId>, audience: HomeAudience): WidgetLayout[] {
  const def = BY_ID.get(id);
  if (!def || !def.audiences.includes(audience) || widgets.some((w) => w.id === id)) return widgets;
  const item: WidgetLayout = { id, w: def.w, h: def.h };
  // New number cards join the other cards; panels go to the end.
  if (isStatWidget(id)) {
    let lastStat = -1;
    widgets.forEach((w, i) => { if (isStatWidget(w.id)) lastStat = i; });
    return [...widgets.slice(0, lastStat + 1), item, ...widgets.slice(lastStat + 1)];
  }
  return [...widgets, item];
}

export function removeWidget(widgets: WidgetLayout[], id: WidgetId): WidgetLayout[] {
  return widgets.filter((w) => w.id !== id);
}

/** Moves one widget to where another one sits (drag to reorder). */
export function moveWidget(widgets: WidgetLayout[], activeId: string, overId: string): WidgetLayout[] {
  const from = widgets.findIndex((w) => w.id === activeId);
  const to = widgets.findIndex((w) => w.id === overId);
  if (from < 0 || to < 0 || from === to) return widgets;
  const next = [...widgets];
  const [moved] = next.splice(from, 1);
  if (!moved) return widgets;
  next.splice(to, 0, moved);
  return next;
}

export function resizeWidget(widgets: WidgetLayout[], id: WidgetId, w: number, h: number | null): WidgetLayout[] {
  const def = widgetDef(id);
  if (!def) return widgets;
  // A chart has no "as tall as its content" height: it goes back to its standard one.
  const height = h ?? (isChartWidget(id) ? def.h : null);
  return widgets.map((item) => item.id !== id ? item : {
    ...item,
    w: clamp(Math.round(w), def.minW, HOME_COLS),
    h: height === null ? null : clamp(Math.round(height), minH(def), MAX_WIDGET_H),
  });
}

export type StartView = { id: string; is_default: boolean; is_shared: boolean; source_view_id: string | null };

/**
 * The view a person starts from: their own default, else their copy of a view an admin assigned
 * them, else the assigned view itself. Null means the standard layout.
 */
export function pickStartView<T extends StartView>(own: T[], assigned: T[]): T | null {
  const mine = own.find((v) => v.is_default);
  if (mine) return mine;
  for (const team of assigned) {
    const copy = own.find((v) => v.source_view_id === team.id);
    return copy ?? team;
  }
  return null;
}
