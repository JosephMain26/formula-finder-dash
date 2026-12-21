import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  addWidget, allowedWidgets, defaultWidgets, moveWidget, pickStartView, removeWidget, resizeWidget,
  sanitizeViewConfig, sanitizeWidgets,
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
      "stat:marketer_parts", "stat:office_parts", "stat:best_tech", "stat:best_marketer", "analytics",
    ]) assert.ok(!tech.includes(banned), banned);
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
    assert.equal(ids(addWidget(start, "analytics", "staff")).at(-1), "analytics");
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
