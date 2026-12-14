import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { isActivePath, mobileNav } from "./navItems";

const paths = (items: { to: string }[]) => items.map((i) => i.to);

const keys = (items: { key: string }[]) => items.map((i) => i.key);

describe("mobileNav", () => {
  it("gives admins Jobs, Schedule, Billing on the bar and Expenses plus every other page under More", () => {
    const nav = mobileNav({ isAdmin: true, can: () => true });
    assert.deepEqual(paths(nav.tabs), ["/", "/schedule", "/billing"]);
    assert.deepEqual(paths(nav.more), [
      "/expenses", "/clients", "/companies", "/dispatch", "/reports", "/databoard",
      "/technicians", "/installers", "/upload", "/settings",
    ]);
  });

  it("shows a technician only Jobs and Schedule", () => {
    const nav = mobileNav({ isAdmin: false, can: () => false });
    assert.deepEqual(paths(nav.tabs), ["/", "/schedule"]);
    assert.deepEqual(nav.more, []);
  });

  it("adds Databoard only with the databoard.view permission", () => {
    const nav = mobileNav({ isAdmin: false, can: (k) => k === "databoard.view" });
    assert.deepEqual(paths([...nav.tabs, ...nav.more]), ["/", "/schedule", "/databoard"]);
  });

  it("orders the + actions Parse message, New job, New invoice, New estimate for admins", () => {
    assert.deepEqual(keys(mobileNav({ isAdmin: true, can: () => true }).actions), ["parse", "job", "invoice", "estimate"]);
  });

  it("gives a technician only the job actions, never invoices or estimates", () => {
    assert.deepEqual(keys(mobileNav({ isAdmin: false, can: () => true }).actions), ["parse", "job"]);
  });
});

describe("isActivePath", () => {
  it("highlights Jobs only on the home page", () => {
    assert.equal(isActivePath("/", "/"), true);
    assert.equal(isActivePath("/billing", "/"), false);
    assert.equal(isActivePath("/billing", "/billing"), true);
  });
});
