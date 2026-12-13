import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { isActivePath, mobileNav } from "./navItems";

const paths = (items: { to: string }[]) => items.map((i) => i.to);

describe("mobileNav", () => {
  it("gives admins Jobs, Schedule, Billing, Expenses and every other page under More", () => {
    const nav = mobileNav({ isAdmin: true, can: () => true });
    assert.deepEqual(paths(nav.tabs), ["/", "/schedule", "/billing", "/expenses"]);
    assert.deepEqual(paths(nav.more), [
      "/clients", "/companies", "/dispatch", "/reports", "/databoard",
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
});

describe("isActivePath", () => {
  it("highlights Jobs only on the home page", () => {
    assert.equal(isActivePath("/", "/"), true);
    assert.equal(isActivePath("/billing", "/"), false);
    assert.equal(isActivePath("/billing", "/billing"), true);
  });
});
