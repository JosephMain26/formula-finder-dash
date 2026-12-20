import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { reorderBillingItems } from "./billingItemOrder";

describe("billing line reordering", () => {
  const items = [
    { dragId: "a", sort_order: 0, name: "Spring", qty: 2, unit_price: 50 },
    { dragId: "b", id: "saved-line", sort_order: 1, name: "Labor", qty: 1, unit_price: 100 },
    { dragId: "c", sort_order: 2, name: "Hinge", qty: 3, unit_price: 10 },
  ];
  it("moves a line down and assigns consecutive sort orders without changing its values", () => {
    assert.deepEqual(reorderBillingItems(items, "a", "c"), [
      { ...items[1], sort_order: 0 }, { ...items[2], sort_order: 1 }, { ...items[0], sort_order: 2 },
    ]);
    assert.deepEqual(items.map((item) => item.dragId), ["a", "b", "c"]);
  });
  it("moves a line up", () => {
    assert.deepEqual(reorderBillingItems(items, "c", "a").map((item) => [item.dragId, item.sort_order]), [["c", 0], ["a", 1], ["b", 2]]);
  });
  it("ignores a cancelled, unchanged or stale target", () => {
    assert.equal(reorderBillingItems(items, "a", "a"), items);
    assert.equal(reorderBillingItems(items, "a", "missing"), items);
    assert.equal(reorderBillingItems(items, "missing", "b"), items);
  });
});