import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { addOrIncrement, categoryScope, matchesSearch, recentProducts, searchProducts } from "./productSearch";

const spring = { id: "p1", name: "207X2.000X 22.0 L TORSION SPRING", sku: "SPR-207-22L", description: "Left wound" };
const hinge = { id: "p2", name: "#3 14 GA HINGE", sku: "HNG-3", description: null };
const labor = { id: "p3", name: "Labor Hour", sku: null, description: "Service call and install" };
const ALL = [spring, hinge, labor];

describe("matchesSearch", () => {
  it("finds all words in any order, ignoring case", () => {
    assert.equal(matchesSearch(spring, "207 22 L"), true);
    assert.equal(matchesSearch(hinge, "hinge 14"), true);
    assert.equal(matchesSearch(hinge, "14  HINGE "), true);
  });

  it("needs every word to match", () => {
    assert.equal(matchesSearch(hinge, "hinge 18"), false);
    assert.equal(matchesSearch(spring, "207 hinge"), false);
  });

  it("searches SKU and description too", () => {
    assert.deepEqual(searchProducts(ALL, "hng").map((p) => p.id), ["p2"]);
    assert.deepEqual(searchProducts(ALL, "install call").map((p) => p.id), ["p3"]);
    assert.deepEqual(searchProducts(ALL, "left 207").map((p) => p.id), ["p1"]);
  });

  it("an empty search matches everything", () => {
    assert.equal(searchProducts(ALL, "   ").length, 3);
  });
});

describe("categoryScope", () => {
  const cats = [
    { id: "top", parent_id: null },
    { id: "sub", parent_id: "top" },
    { id: "other", parent_id: null },
  ];
  it("covers a top category and its sub-categories", () => {
    assert.deepEqual([...(categoryScope("top", cats) ?? [])].sort(), ["sub", "top"]);
    assert.deepEqual([...(categoryScope("sub", cats) ?? [])], ["sub"]);
    assert.equal(categoryScope(null, cats), null);
  });
});

describe("recentProducts", () => {
  it("returns catalog products newest first, without repeats or unknown names", () => {
    const got = recentProducts(["labor hour", "Custom gate", null, "#3 14 GA HINGE", "Labor Hour"], ALL);
    assert.deepEqual(got.map((p) => p.id), ["p3", "p2"]);
  });
  it("respects the limit", () => {
    assert.equal(recentProducts(["Labor Hour", "#3 14 GA HINGE"], ALL, 1).length, 1);
  });
});

describe("addOrIncrement", () => {
  const make = (name: string) => (i: number) => ({ name, qty: 1, sort_order: i });
  it("adds a new line at qty 1", () => {
    const out = addOrIncrement([{ name: "A", qty: 2, sort_order: 0 }], "B", make("B"));
    assert.deepEqual(out.map((i) => [i.name, i.qty, i.sort_order]), [["A", 2, 0], ["B", 1, 1]]);
  });
  it("adds +1 to the existing line instead of a second line", () => {
    const out = addOrIncrement([{ name: "A", qty: 2, sort_order: 0 }], " a ", make("A"));
    assert.deepEqual(out.map((i) => [i.name, i.qty]), [["A", 3]]);
  });
});
