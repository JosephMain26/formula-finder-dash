import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  addChart, addWidget, allowedWidgets, canUseCharts, defaultWidgets, moveWidget, pickStartView, removeWidget, resizeWidget,
  sanitizeViewConfig, sanitizeWidgets, setChart, widgetDef, MAX_CHARTS,
} from "./homeLayout";

const ids = (items: { id: string }[]) => items.map((i) => i.id);

describe("home layout defaults", () => {
  it("starts staff with Revenue, Jobs done, Owed to techs, Owed to marketers, then Today, Needs attention and the Jobs table", () => {
    assert.deepEqual(ids(defaultWidgets("staff")), [
      "stat:total_revenue", "stat:jobs_done", "stat:tech_total", "stat:marketer_total", "today", "attention", "jobs",
    ]);
  });

  it("keeps every earlier stat card available in the picker for staff", () => {
    const staff = ids(allowedWidgets("staff"));
    for (const key of [
      "total_jobs", "office_total", "avg_job_revenue", "marketer_parts", "office_parts", "tech_parts",
      "best_tech", "best_marketer", "top_job_types", "open_jobs", "quotes_given",
    ]) assert.ok(staff.includes(`stat:${key}`), key);
  });
});

describe("technician home", () => {
  it("never offers company revenue, office or marketer totals, or other technicians' numbers", () => {
    const tech = ids(allowedWidgets("tech"));
    for (const banned of [
      "stat:total_revenue", "stat:office_total", "stat:marketer_total", "stat:tech_total", "stat:avg_job_revenue",
      "stat:marketer_parts", "stat:office_parts", "stat:best_tech", "stat:best_marketer",
    ]) assert.ok(!tech.includes(banned), banned);
    assert.equal(canUseCharts("tech"), false);
    assert.ok(tech.includes("stat:my_earned"));
    assert.ok(tech.includes("stat:my_owed"));
    assert.ok(tech.includes("today"));
    assert.ok(tech.includes("jobs"));
  });

  it("strips company widgets from a view an admin built before a technician sees it", () => {
    const cfg = sanitizeViewConfig({ widgets: defaultWidgets("staff"), filters: { tech: "Bob" }, columns: ["price"] }, "tech");
    assert.deepEqual(ids(cfg.widgets), ["stat:jobs_done", "today", "attention", "jobs"]);
    // The technician filter is hidden for technicians, so a saved one must not apply.
    assert.equal(cfg.filters.tech, "");
    assert.equal(sanitizeViewConfig({ filters: { tech: "Bob" } }, "staff").filters.tech, "Bob");
    assert.deepEqual(cfg.columns, ["price"]);
  });

  it("refuses to add a company widget for a technician", () => {
    const start = defaultWidgets("tech");
    assert.equal(addWidget(start, "stat:total_revenue", "tech"), start);
  });
});

describe("layout operations", () => {
  it("falls back to the default when a stored layout is empty or broken", () => {
    assert.deepEqual(sanitizeWidgets(null, "staff"), defaultWidgets("staff"));
    assert.deepEqual(sanitizeWidgets([{ id: "nope" }], "staff"), defaultWidgets("staff"));
  });

  it("drops duplicates and clamps sizes", () => {
    const out = sanitizeWidgets([{ id: "jobs", w: 99, h: 5 }, { id: "jobs", w: 6, h: null }, { id: "today", w: 1 }], "staff");
    assert.deepEqual(out, [{ id: "jobs", w: 12, h: 96 }, { id: "today", w: 3, h: null }]);
  });

  it("adds a number card after the other cards and panels at the end, once", () => {
    const start = defaultWidgets("staff");
    const withCard = addWidget(start, "stat:office_total", "staff");
    assert.equal(ids(withCard)[4], "stat:office_total");
    assert.equal(addWidget(withCard, "stat:office_total", "staff"), withCard);
    assert.equal(ids(addWidget(removeWidget(start, "today"), "today", "staff")).at(-1), "today");
  });

  it("removes, reorders and resizes", () => {
    const start = defaultWidgets("staff");
    assert.ok(!ids(removeWidget(start, "today")).includes("today"));
    assert.deepEqual(ids(moveWidget(start, "jobs", "stat:total_revenue")).slice(0, 2), ["jobs", "stat:total_revenue"]);
    const resized = resizeWidget(start, "today", 20, 10);
    assert.deepEqual(resized.find((w) => w.id === "today"), { id: "today", w: 12, h: 96 });
  });
});

describe("pickStartView", () => {
  const v = (id: string, over: Partial<{ is_default: boolean; is_shared: boolean; source_view_id: string | null }> = {}) =>
    ({ id, is_default: false, is_shared: false, source_view_id: null, ...over });

  it("prefers the person's own default", () => {
    assert.equal(pickStartView([v("a"), v("b", { is_default: true })], [v("t", { is_shared: true })])?.id, "b");
  });
  it("then their own copy of the assigned view, then the assigned view", () => {
    assert.equal(pickStartView([v("copy", { source_view_id: "t" })], [v("t", { is_shared: true })])?.id, "copy");
    assert.equal(pickStartView([v("a")], [v("t", { is_shared: true })])?.id, "t");
  });
  it("uses the standard layout when nothing is saved or assigned", () => {
    assert.equal(pickStartView([v("a")], []), null);
  });
});

describe("chart widgets", () => {
  const start = defaultWidgets("staff");

  it("adds as many charts as wanted, each its own widget at the end", () => {
    const two = addChart(addChart(start, "chart:one", "staff"), "chart:two", "staff", { metric: "revenue_per_day", type: "line" });
    assert.deepEqual(two.slice(-2), [
      { id: "chart:one", w: 4, h: 300, chart: { metric: "popular_job", type: "bar" } },
      { id: "chart:two", w: 4, h: 300, chart: { metric: "revenue_per_day", type: "line" } },
    ]);
    assert.equal(addChart(two, "chart:one", "staff"), two);
    assert.equal(widgetDef("chart:one")?.label, "Chart");
  });

  it("never gives a technician a chart", () => {
    const tech = defaultWidgets("tech");
    assert.equal(addChart(tech, "chart:one", "tech"), tech);
    const fromAdmin = sanitizeWidgets([{ id: "today" }, { id: "chart:one", w: 6, h: 400, chart: { metric: "profit_per_tech", type: "bar" } }], "tech");
    assert.deepEqual(ids(fromAdmin), ["today"]);
    assert.deepEqual(ids(sanitizeWidgets([{ id: "today" }, { id: "analytics" }], "tech")), ["today"]);
  });

  it("stops at the chart limit", () => {
    let list = start;
    for (let i = 0; i < MAX_CHARTS + 3; i++) list = addChart(list, `chart:c${i}`, "staff");
    assert.equal(list.filter((w) => w.id.startsWith("chart:")).length, MAX_CHARTS);
  });

  it("keeps each chart's metric, type and size through a saved view", () => {
    const saved = setChart(resizeWidget(addChart(start, "chart:one", "staff"), "chart:one", 6, 420), "chart:one", { metric: "profit_per_tech", type: "pie" });
    const back = sanitizeViewConfig(JSON.parse(JSON.stringify({ widgets: saved })), "staff").widgets;
    assert.deepEqual(back.at(-1), { id: "chart:one", w: 6, h: 420, chart: { metric: "profit_per_tech", type: "pie" } });
    assert.deepEqual(moveWidget(back, "chart:one", "jobs").at(-2), back.at(-1));
    assert.ok(!ids(removeWidget(back, "chart:one")).includes("chart:one"));
  });

  it("repairs a broken chart and never lets it shrink below a readable height", () => {
    const out = sanitizeWidgets([{ id: "chart:x", w: 1, h: 20, chart: { metric: "nope", type: "donut" } }, { id: "chart:bad id" }], "staff");
    assert.deepEqual(out, [{ id: "chart:x", w: 3, h: 200, chart: { metric: "popular_job", type: "bar" } }]);
    assert.equal(resizeWidget(out, "chart:x", 5, null)[0]?.h, 300);
    assert.equal(resizeWidget(out, "chart:x", 5, 10)[0]?.h, 200);
  });
});

describe("old combined Analytics widget", () => {
  const legacy = [
    { id: "1", metric: "profit_per_tech", type: "bar" },
    { id: "2", metric: "revenue_per_day", type: "line" },
  ];

  it("becomes one chart widget per chart, in its place", () => {
    const out = sanitizeViewConfig({ widgets: [{ id: "today", w: 7, h: 340 }, { id: "analytics", w: 5, h: null }, { id: "jobs", w: 12, h: null }] }, "staff", legacy).widgets;
    assert.deepEqual(out, [
      { id: "today", w: 7, h: 340 },
      { id: "chart:a1", w: 5, h: 300, chart: { metric: "profit_per_tech", type: "bar" } },
      { id: "chart:a2", w: 5, h: 300, chart: { metric: "revenue_per_day", type: "line" } },
      { id: "jobs", w: 12, h: null },
    ]);
    // Already converted layouts stay as they are.
    assert.deepEqual(sanitizeWidgets(out, "staff", legacy), out);
  });

  it("splits a fixed height between its charts", () => {
    const out = sanitizeWidgets([{ id: "analytics", w: 6, h: 700 }], "staff", legacy);
    assert.deepEqual(out.map((w) => [w.w, w.h]), [[6, 350], [6, 350]]);
  });

  it("uses its three standard charts when the person never changed them", () => {
    const out = sanitizeWidgets([{ id: "analytics", w: 5, h: null }], "staff", undefined);
    assert.deepEqual(out.map((w) => w.chart), [
      { metric: "revenue_per_day", type: "line" }, { metric: "popular_job", type: "pie" }, { metric: "jobs_per_tech", type: "bar" },
    ]);
  });

  it("leaves no chart when every chart had been removed from it", () => {
    assert.deepEqual(ids(sanitizeWidgets([{ id: "today" }, { id: "analytics" }], "staff", [])), ["today"]);
  });
});
