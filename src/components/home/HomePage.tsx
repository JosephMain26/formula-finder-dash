import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, Plus, RotateCcw, Settings2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { JobFilters } from "@/components/JobFilters";
import { JobsTable } from "@/components/JobsTable";
import { JobDialog } from "@/components/AddJobDialog";
import { ALL_COLUMNS, ColumnToggle, useColumnVisibility, type ColumnKey } from "@/components/ColumnToggle";
import { ExportReportDialog } from "@/components/ExportReportDialog";
import { BulkEditBar } from "@/components/BulkEditBar";
import { ParseMessageDialog } from "@/components/ParseMessageDialog";
import { DateRangePresets, type DateRange } from "@/components/DateRangePresets";
import { AlertsBell } from "@/components/AlertsBell";
import { QuotesPanel, type QuotesMode } from "@/components/QuotesPanel";
import { HomeGrid } from "@/components/home/HomeGrid";
import { ChartWidget } from "@/components/home/ChartWidget";
import { StatWidget } from "@/components/home/StatWidget";
import { TodayWidget } from "@/components/home/TodayWidget";
import { AttentionWidget } from "@/components/home/AttentionWidget";
import { ViewsMenu } from "@/components/home/ViewsMenu";
import { TeamViewsDialog } from "@/components/home/TeamViewsDialog";
import { computeStat } from "@/components/home/stats";
import { useAuth } from "@/lib/auth-context";
import { useBelowLg } from "@/hooks/use-below-lg";
import { JOBS_CHANGED_EVENT } from "@/lib/appEvents";
import { loadUserPrefs, saveUserPrefs, getPref } from "@/lib/userPrefs";
import { loadStatuses } from "@/lib/jobSchema";
import { followupState, isQuoteJob, loadFollowupDelay, nextFollowup, todayStr } from "@/lib/quotes";
import { attentionCounts, type AttentionDoc } from "@/lib/homeAttention";
import { loadDocuments } from "@/lib/billing";
import { invoiceBalance } from "@/lib/invoicePayments";
import {
  DEFAULT_CHART, EMPTY_FILTERS, MAX_CHARTS, addChart, addWidget, allowedWidgets, canUseCharts, defaultWidgets, filtersFor,
  isChartWidget, isStatWidget, moveWidget, pickStartView, removeWidget, resizeWidget, sanitizeFilters, sanitizeViewConfig,
  sanitizeWidgets, setChart, statKeyOf, widgetDef,
  type HomeAudience, type HomeFilters, type HomeViewConfig, type WidgetLayout,
} from "@/lib/homeLayout";
import {
  createHomeView, deleteHomeView, loadHomeViews, setDefaultHomeView, updateHomeView, type HomeView, type HomeViews,
} from "@/lib/homeViews";

type Job = Tables<"jobs">;

function getGreeting(d = new Date()) {
  const h = d.getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

type SortKey = "job_date_desc" | "job_date_asc" | "created_desc" | "created_asc" | "price_desc" | "price_asc";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "job_date_desc", label: "Date (newest first)" },
  { key: "job_date_asc", label: "Date (oldest first)" },
  { key: "created_desc", label: "Created (newest first)" },
  { key: "created_asc", label: "Created (oldest first)" },
  { key: "price_desc", label: "Price (high to low)" },
  { key: "price_asc", label: "Price (low to high)" },
];
const isSortKey = (v: string): v is SortKey => SORT_OPTIONS.some((o) => o.key === v);
const COLUMN_KEYS = new Set<string>(ALL_COLUMNS.map((c) => c.key));
const NO_VIEWS: HomeViews = { own: [], assigned: [], team: [] };
/**
 * The charts this person had in the old combined Analytics widget. It kept them in their
 * preferences, so a layout or saved view that still holds that widget is converted with these.
 */
const legacyCharts = () => getPref<unknown>("analytics.charts");

/**
 * The page after sign-in. `jobsOnly` is the Jobs page: the same jobs table, filters and
 * header without the other widgets or saved views.
 */
export function HomePage({ jobsOnly = false }: { jobsOnly?: boolean }) {
  const { user, role, roles, isAdmin, isManager, displayName, canViewAll } = useAuth();
  const userId = user?.id ?? null;
  // Technicians (who are not also admin or manager) get a home built only from their own jobs.
  // The jobs themselves are limited in the database by home_jobs(), not here.
  const audience: HomeAudience = roles.includes("tech") && !isAdmin && !isManager ? "tech" : "staff";
  const belowLg = useBelowLg();

  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const { visibleColumns, toggle: toggleColumn, showAll: showAllColumns, setVisible: setVisibleColumns } = useColumnVisibility();
  const [filters, setFilters] = useState<HomeFilters>(EMPTY_FILTERS);
  const [widgets, setWidgets] = useState<WidgetLayout[]>(() => defaultWidgets("staff"));
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [greeting, setGreeting] = useState<string>(() => getGreeting());
  const [hydrated, setHydrated] = useState(false);
  const [columnsRestored, setColumnsRestored] = useState(false);
  const [managedStatuses, setManagedStatuses] = useState<string[]>([]);
  const [quotesMode, setQuotesMode] = useState<QuotesMode | null>(null);
  const [followupDelay, setFollowupDelay] = useState(2);
  const [customizing, setCustomizing] = useState(false);
  const [parseOpen, setParseOpen] = useState(false);
  const [views, setViews] = useState<HomeViews>(NO_VIEWS);
  const [viewId, setViewId] = useState<string | null>(null);
  const [teamOpen, setTeamOpen] = useState(false);
  const [billingDocs, setBillingDocs] = useState<AttentionDoc[] | null>(null);

  const setFilter = <K extends keyof HomeFilters>(key: K, value: HomeFilters[K]) => setFilters((f) => ({ ...f, [key]: value }));
  const sortBy: SortKey = isSortKey(filters.sortBy) ? filters.sortBy : "job_date_desc";
  const dateRange: DateRange | null = filters.dateRange;

  useEffect(() => { loadStatuses().then((s) => setManagedStatuses(s.map((x) => x.name))); }, []);
  useEffect(() => { loadFollowupDelay().then(setFollowupDelay); }, []);

  const applyConfig = useCallback((cfg: HomeViewConfig) => {
    setWidgets(cfg.widgets);
    setFilters(filtersFor(cfg.filters, audience));
    if (cfg.columns) {
      setVisibleColumns(cfg.columns.filter((c): c is ColumnKey => COLUMN_KEYS.has(c)));
      setColumnsRestored(true);
    }
  }, [setVisibleColumns, audience]);

  // Restore where the person left off; on the first visit of a browser session start from
  // their default view (or the one an admin assigned them).
  useEffect(() => {
    if (!userId || !role) return;
    let cancelled = false;
    const loadViews = jobsOnly ? Promise.resolve(NO_VIEWS) : loadHomeViews(userId, roles).catch(() => NO_VIEWS);
    void Promise.all([loadUserPrefs(), loadViews]).then(([, loaded]) => {
      if (cancelled) return;
      const d = (getPref<Record<string, unknown>>("dashboard") ?? {}) as Record<string, unknown>;
      const h = (getPref<Record<string, unknown>>("home") ?? {}) as Record<string, unknown>;
      let cfg: HomeViewConfig = {
        widgets: sanitizeWidgets(h["widgets"], audience, legacyCharts()),
        filters: sanitizeFilters({
          search: d["search"], status: d["statusFilter"], tech: d["techFilter"], company: d["companyFilter"],
          jobType: d["jobTypeFilter"], paid: d["paidFilter"], sortBy: d["sortBy"], dateRange: d["dateRange"],
        }),
        columns: Array.isArray(h["columns"]) ? (h["columns"] as string[]) : null,
      };
      let active = typeof h["viewId"] === "string" ? (h["viewId"] as string) : null;
      if (!jobsOnly) {
        const known = [...loaded.own, ...loaded.team];
        const sessionKey = `home-view-started:${userId}`;
        let started = true;
        try {
          started = sessionStorage.getItem(sessionKey) === "1";
          sessionStorage.setItem(sessionKey, "1");
        } catch { /* storage unavailable: keep where the person left off */ }
        const start = started ? null : pickStartView(loaded.own, loaded.assigned);
        if (start) {
          cfg = sanitizeViewConfig(start.config, audience, legacyCharts());
          active = start.id;
        } else if (active && !known.some((v) => v.id === active)) {
          active = null;
        }
        setViews(loaded);
        setViewId(active);
      }
      applyConfig(cfg);
      setHydrated(true);
    });
    return () => { cancelled = true; };
    // Runs once per signed-in person; role arrives a moment after the session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, role, jobsOnly]);

  // Keep the working layout, filters and columns per person, as the dashboard always did for filters.
  useEffect(() => {
    if (!hydrated) return;
    saveUserPrefs({
      dashboard: {
        search: filters.search, statusFilter: filters.status, techFilter: filters.tech, companyFilter: filters.company,
        jobTypeFilter: filters.jobType, paidFilter: filters.paid, dateRange: filters.dateRange, sortBy,
      },
      home: {
        columns: Array.from(visibleColumns),
        ...(jobsOnly ? {} : { widgets, viewId }),
      },
    });
  }, [hydrated, filters, sortBy, visibleColumns, widgets, viewId, jobsOnly]);

  // Re-evaluate the greeting at the next top of the hour so it flips without a reload.
  useEffect(() => {
    const now = new Date();
    const msToNextHour = (60 - now.getMinutes()) * 60_000 - now.getSeconds() * 1000 - now.getMilliseconds() + 50;
    let interval: ReturnType<typeof setInterval> | undefined;
    const timeout = setTimeout(() => {
      setGreeting(getGreeting());
      interval = setInterval(() => setGreeting(getGreeting()), 60 * 60 * 1000);
    }, msToNextHour);
    return () => { clearTimeout(timeout); if (interval) clearInterval(interval); };
  }, []);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }
  function toggleSelectAll(ids: string[], select: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => { if (select) next.add(id); else next.delete(id); });
      return next;
    });
  }
  function clearSelection() { setSelectedIds(new Set()); }

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    // home_jobs() returns the jobs this person may see; for technicians only their own.
    const { data, error } = await supabase
      .rpc("home_jobs")
      .order("job_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });
    if (error) toast.error("Could not load jobs");
    setJobs((data as Job[] | null) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { void fetchJobs(); }, [fetchJobs]);
  useEffect(() => {
    const onChanged = () => { void fetchJobs(); };
    window.addEventListener(JOBS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(JOBS_CHANGED_EVENT, onChanged);
  }, [fetchJobs]);

  // Estimates and invoices for "Needs attention": the same people who have Billing in their menu.
  const showsBilling = isAdmin && !jobsOnly;
  useEffect(() => {
    if (!showsBilling) { setBillingDocs(null); return; }
    loadDocuments().then((docs) => setBillingDocs(docs.map((d) => ({
      ...d, balance: invoiceBalance(d, d.total, d.payments_total ?? 0, d.job_deposit).balance,
    })))).catch(() => setBillingDocs([]));
  }, [showsBilling]);

  const uniqueValues = useMemo(() => {
    const get = (key: keyof Job) => [...new Set(jobs.map((j) => j[key]).filter(Boolean) as string[])].sort();
    const derivedStatuses = get("status");
    const statuses = managedStatuses.length
      ? Array.from(new Set([...managedStatuses, ...derivedStatuses]))
      : derivedStatuses;
    return {
      techs: get("tech_name"),
      companies: [...new Set(jobs.flatMap((j) => [j.company_1, j.company]).map((v) => (v || "").trim()).filter(Boolean))].sort(),
      jobTypes: get("job_type"),
      statuses,
    };
  }, [jobs, managedStatuses]);

  const inRange = useCallback((job: Job) => {
    if (!dateRange) return true;
    return !!job.job_date && job.job_date >= dateRange.from && job.job_date <= dateRange.to;
  }, [dateRange]);

  const filtered = useMemo(() => {
    const { search, status, tech, company, jobType, paid } = filters;
    return jobs.filter((job) => {
      if (search) {
        const s = search.toLowerCase();
        const searchable = [job.company_1, job.company, job.tech_name, job.po_number, job.address, job.notes, job.phone_no].join(" ").toLowerCase();
        if (!searchable.includes(s)) return false;
      }
      if (status && status !== "all" && job.status !== status) return false;
      if (tech && tech !== "all" && job.tech_name !== tech) return false;
      if (company && company !== "all" && (job.company_1 || "").trim() !== company && (job.company || "").trim() !== company) return false;
      if (jobType && jobType !== "all" && job.job_type !== jobType) return false;
      if (paid === "yes" && !job.paid) return false;
      if (paid === "no" && job.paid) return false;
      return inRange(job);
    });
  }, [jobs, filters, inRange]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    const cmpStr = (a: string | null, b: string | null) => (a || "").localeCompare(b || "");
    const cmpNum = (a: number | null, b: number | null) => Number(a || 0) - Number(b || 0);
    switch (sortBy) {
      case "job_date_asc": return arr.sort((a, b) => cmpStr(a.job_date, b.job_date));
      case "job_date_desc": return arr.sort((a, b) => cmpStr(b.job_date, a.job_date));
      case "created_asc": return arr.sort((a, b) => cmpStr(a.created_at, b.created_at));
      case "created_desc": return arr.sort((a, b) => cmpStr(b.created_at, a.created_at));
      case "price_asc": return arr.sort((a, b) => cmpNum(a.price, b.price));
      case "price_desc": return arr.sort((a, b) => cmpNum(b.price, a.price));
      default: return arr;
    }
  }, [filtered, sortBy]);

  // Numbers follow the table's filters while the table is on the page (as before);
  // with the table removed its hidden filters no longer apply, only the date range.
  const hasJobsTable = jobsOnly || widgets.some((w) => w.id === "jobs");
  const statJobs = useMemo(() => (hasJobsTable ? filtered : jobs.filter(inRange)), [hasJobsTable, filtered, jobs, inRange]);

  const today = todayStr();
  const todayJobs = useMemo(() => jobs.filter((j) => j.job_date === today), [jobs, today]);
  const quotesDue = useMemo(
    () => jobs.filter(isQuoteJob).filter((j) => followupState(nextFollowup(j, followupDelay)) !== "upcoming").length,
    [jobs, followupDelay],
  );
  const billingCounts = useMemo(() => {
    if (!billingDocs) return null;
    const jobsWithDeposit = new Set(jobs.filter((j) => j.deposit_received).map((j) => j.id));
    return attentionCounts(billingDocs, today, jobsWithDeposit);
  }, [billingDocs, jobs, today]);

  function clearFilters() {
    setFilters((f) => ({ ...EMPTY_FILTERS, sortBy: f.sortBy }));
  }

  // ---- Saved views ----
  const currentConfig = useCallback((): HomeViewConfig => ({
    widgets, filters: { ...filters, sortBy }, columns: Array.from(visibleColumns),
  }), [widgets, filters, sortBy, visibleColumns]);

  const reloadViews = useCallback(async () => {
    if (!userId) return;
    try { setViews(await loadHomeViews(userId, roles)); } catch { /* keep the list we have */ }
  }, [userId, roles]);

  async function viewAction(action: () => Promise<void>, done: string) {
    try {
      await action();
      await reloadViews();
      toast.success(done);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the view");
    }
  }

  function applyView(view: HomeView) {
    applyConfig(sanitizeViewConfig(view.config, audience, legacyCharts()));
    setViewId(view.id);
  }
  function applyStandard() {
    setWidgets(defaultWidgets(audience));
    setFilters(EMPTY_FILTERS);
    setViewId(null);
  }
  const activeOwn = views.own.find((v) => v.id === viewId) ?? null;
  const activeTeam = activeOwn ? null : views.team.find((v) => v.id === viewId) ?? null;

  function saveNewView(name: string) {
    void viewAction(async () => {
      const created = await createHomeView({ name, config: currentConfig() });
      setViewId(created.id);
    }, `Saved “${name}”`);
  }
  function updateActiveView() {
    if (activeOwn) {
      void viewAction(async () => { await updateHomeView(activeOwn.id, { config: currentConfig() }); }, `Updated “${activeOwn.name}”`);
    } else if (activeTeam) {
      // The person's own copy of a view their admin assigned; the admin's original stays as it is.
      void viewAction(async () => {
        const copy = await createHomeView({ name: activeTeam.name, config: currentConfig(), source_view_id: activeTeam.id });
        setViewId(copy.id);
      }, "Saved to your own copy of this view");
    }
  }
  function renameActiveView(name: string) {
    if (activeOwn) void viewAction(async () => { await updateHomeView(activeOwn.id, { name }); }, "View renamed");
  }
  function deleteActiveView() {
    if (!activeOwn || !confirm(`Delete the view “${activeOwn.name}”?`)) return;
    void viewAction(async () => { await deleteHomeView(activeOwn.id); setViewId(null); }, "View deleted");
  }
  function toggleDefaultView() {
    if (!activeOwn || !userId) return;
    const next = activeOwn.is_default ? null : activeOwn.id;
    void viewAction(() => setDefaultHomeView(userId, next), next ? `“${activeOwn.name}” is now your default view` : "Default view removed");
  }
  function resetToAdminView() {
    const source = activeOwn?.source_view_id ? views.team.find((t) => t.id === activeOwn.source_view_id) : null;
    if (!activeOwn || !source) return;
    const cfg = sanitizeViewConfig(source.config, audience, legacyCharts());
    applyConfig(cfg);
    void viewAction(async () => { await updateHomeView(activeOwn.id, { config: cfg }); }, "Reset to the admin view");
  }

  // ---- Widgets ----
  const openQuotes = (mode: QuotesMode) => { if (!customizing) setQuotesMode(mode); };

  const jobsBoard = (
    <div className="h-full min-h-0 space-y-4 overflow-auto rounded-card border bg-card p-3 shadow-xs sm:space-y-5 sm:p-5">
      <JobFilters
        search={filters.search} onSearchChange={(v) => setFilter("search", v)}
        statusFilter={filters.status} onStatusChange={(v) => setFilter("status", v)}
        techFilter={filters.tech} onTechChange={(v) => setFilter("tech", v)}
        companyFilter={filters.company} onCompanyChange={(v) => setFilter("company", v)}
        jobTypeFilter={filters.jobType} onJobTypeChange={(v) => setFilter("jobType", v)}
        paidFilter={filters.paid} onPaidChange={(v) => setFilter("paid", v)}
        onClear={clearFilters}
        techs={uniqueValues.techs}
        companies={uniqueValues.companies}
        jobTypes={uniqueValues.jobTypes}
        statuses={uniqueValues.statuses}
        showTechFilter={canViewAll && audience !== "tech"}
      />
      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Loading jobs...</div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Showing {sorted.length} of {jobs.length} jobs</span>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={sortBy} onValueChange={(v) => setFilter("sortBy", v)}>
                <SelectTrigger className="h-9 w-[200px] text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((o) => (
                    <SelectItem key={o.key} value={o.key} className="text-xs">{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ExportReportDialog jobs={jobs} companies={uniqueValues.companies} />
              <ColumnToggle
                visibleColumns={visibleColumns} onToggle={toggleColumn} onShowAll={showAllColumns}
                onSetVisible={setVisibleColumns} restoreOnMount={!columnsRestored}
              />
            </div>
          </div>
          <BulkEditBar
            selectedIds={[...selectedIds].filter((id) => filtered.some((j) => j.id === id))}
            onClear={clearSelection}
            onChanged={() => { clearSelection(); void fetchJobs(); }}
            statuses={uniqueValues.statuses}
          />
          <JobsTable
            jobs={sorted}
            onJobsChanged={fetchJobs}
            visibleColumns={visibleColumns}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
            onToggleSelectAll={toggleSelectAll}
          />
        </>
      )}
    </div>
  );

  function renderWidget(item: WidgetLayout) {
    const id = item.id;
    if (isChartWidget(id)) {
      return (
        <ChartWidget
          jobs={sorted} spec={item.chart ?? DEFAULT_CHART} customizing={customizing}
          onChange={(spec) => setWidgets((w) => setChart(w, id, spec))}
        />
      );
    }
    const key = statKeyOf(id);
    if (key) {
      const onOpen = key === "open_jobs" ? () => openQuotes("open") : key === "quotes_given" ? () => openQuotes("quotes") : undefined;
      return <StatWidget label={widgetDef(id)?.label ?? ""} stat={computeStat(key, statJobs, jobs, quotesDue)} onOpen={onOpen} />;
    }
    switch (id) {
      case "today": return <TodayWidget jobs={todayJobs} />;
      case "attention":
        return <AttentionWidget billing={billingCounts} quotesDue={quotesDue} onOpenQuotes={() => openQuotes("quotes")} />;
      case "jobs": return jobsBoard;
      default: return null;
    }
  }

  const firstName = (displayName || "").trim().split(/\s+/)[0] || "";
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const picker = allowedWidgets(audience);
  const chartCount = widgets.filter((w) => isChartWidget(w.id)).length;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-3 px-3 py-4 sm:px-6 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0">
            <div className="flex min-w-0 items-start gap-2">
              <h1 className="min-w-0 flex-1 truncate font-display text-xl font-semibold tracking-tight sm:text-2xl">
                {jobsOnly ? "Jobs" : `${greeting}${firstName ? `, ${firstName}` : ""}`}
              </h1>
              {belowLg && <div className="shrink-0"><AlertsBell /></div>}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {dateLabel} · {todayJobs.length} {todayJobs.length === 1 ? "job" : "jobs"} today
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <DateRangePresets range={dateRange} onChange={(r) => setFilter("dateRange", r)} />
            {!jobsOnly && hydrated && (
              <ViewsMenu
                views={views} activeId={viewId} isAdmin={isAdmin}
                onApply={applyView} onStandard={applyStandard} onSaveNew={saveNewView} onUpdate={updateActiveView}
                onRename={renameActiveView} onDelete={deleteActiveView} onToggleDefault={toggleDefaultView}
                onReset={resetToAdminView} onTeam={() => setTeamOpen(true)}
              />
            )}
            {!jobsOnly && (
              <Button variant={customizing ? "default" : "outline"} onClick={() => setCustomizing((c) => !c)} aria-pressed={customizing}>
                <Settings2 className="mr-2 h-4 w-4" /> {customizing ? "Done" : "Customize"}
              </Button>
            )}
            <Button variant="secondary" onClick={() => setParseOpen(true)}>
              <Sparkles className="mr-2 h-4 w-4" /> Parse message
            </Button>
            <JobDialog onJobSaved={fetchJobs} trigger={<Button><Plus className="mr-2 h-4 w-4" /> Create job</Button>} />
          </div>
        </div>
      </header>

      <ParseMessageDialog hideTrigger open={parseOpen} onOpenChange={setParseOpen} onJobSaved={fetchJobs} />
      <QuotesPanel mode={quotesMode} onClose={() => setQuotesMode(null)} jobs={jobs} onChanged={fetchJobs} />

      <main className="mx-auto max-w-[1600px] space-y-4 px-3 py-4 sm:px-6 sm:py-6">
        {jobsOnly ? jobsBoard : !hydrated ? (
          <div className="py-12 text-center text-muted-foreground">Loading…</div>
        ) : (
          <>
            {customizing && (
              <div className="flex flex-wrap items-center gap-2 rounded-card border bg-card p-3 text-sm">
                <span className="min-w-0 flex-1 text-muted-foreground">
                  Drag the handle to reorder, the corner to resize, ✕ to remove. Save the result from the View menu.
                </span>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm"><Plus className="mr-1 h-4 w-4" /> Add card</Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-72">
                    <div className="max-h-80 space-y-3 overflow-auto">
                      {([["Key numbers", true], ["Sections", false]] as const).map(([title, stats]) => (
                        <div key={title} className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground">{title}</p>
                          {picker.filter((d) => isStatWidget(d.id) === stats).map((d) => {
                            const on = widgets.some((w) => w.id === d.id);
                            return (
                              <label key={d.id} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
                                <Checkbox
                                  checked={on}
                                  onCheckedChange={() => setWidgets((w) => (on ? removeWidget(w, d.id) : addWidget(w, d.id, audience)))}
                                />
                                <span>{d.label}</span>
                              </label>
                            );
                          })}
                          {!stats && canUseCharts(audience) && (
                            <Button
                              variant="ghost" size="sm" className="-ml-2 min-h-9 w-full justify-start gap-2 px-2 font-normal"
                              disabled={chartCount >= MAX_CHARTS}
                              onClick={() => setWidgets((w) => addChart(w, `chart:${crypto.randomUUID()}`, audience))}
                            >
                              <Plus className="h-4 w-4" />
                              <span>Chart</span>
                              {chartCount > 0 && <span className="ml-auto text-xs text-muted-foreground">{chartCount} on the page</span>}
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
                <Button variant="outline" size="sm" onClick={() => setWidgets(defaultWidgets(audience))}>
                  <RotateCcw className="mr-1 h-4 w-4" /> Reset layout
                </Button>
              </div>
            )}
            {widgets.length === 0 ? (
              <div className="rounded-card border bg-card p-8 text-center text-sm text-muted-foreground">
                <BarChart3 className="mx-auto mb-2 h-6 w-6" />
                Nothing on this page yet. Choose Customize, then Add card.
              </div>
            ) : (
              <HomeGrid
                widgets={widgets}
                customizing={customizing}
                render={renderWidget}
                onMove={(a, b) => setWidgets((w) => moveWidget(w, a, b))}
                onResize={(id, w, h) => setWidgets((list) => resizeWidget(list, id, w, h))}
                onRemove={(id) => setWidgets((w) => removeWidget(w, id))}
              />
            )}
          </>
        )}
      </main>

      {isAdmin && !jobsOnly && (
        <TeamViewsDialog
          open={teamOpen} onOpenChange={setTeamOpen} views={views.team}
          currentConfig={currentConfig} onChanged={() => void reloadViews()} onOpenView={applyView}
        />
      )}
    </div>
  );
}
