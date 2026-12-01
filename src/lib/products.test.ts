import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { categoryLabel, findMatchingProduct, type Product, type ProductCategory } from "./products";

const PRODUCTS: Product[] = [
  { id: "p1", category_id: "c2", name: "Torsion Spring 207x2x24", sku: "SPR-207", description: null, unit_price: 95, unit: "each", photo_path: null, active: true, sort_order: 0 },
  { id: "p2", category_id: "c1", name: "Labor Hour", sku: "LAB-01", description: null, unit_price: 120, unit: "hr", photo_path: null, active: true, sort_order: 1 },
];

describe("findMatchingProduct", () => {
  it("matches by exact SKU", () => {
    assert.equal(findMatchingProduct("spr-207", PRODUCTS)?.id, "p1");
  });

  it("matches by exact name or partial phrase", () => {
    assert.equal(findMatchingProduct("Torsion Spring 207x2x24", PRODUCTS)?.id, "p1");
    assert.equal(findMatchingProduct("torsion spring", PRODUCTS)?.id, "p1");
  });

  it("returns null when no catalog item matches", () => {
    assert.equal(findMatchingProduct("Custom Wooden Gate", PRODUCTS), null);
  });
});

describe("categoryLabel", () => {
  const cats: ProductCategory[] = [
    { id: "c1", business: "Garage", name: "Parts", parent_id: null, sort_order: 0 },
    { id: "c2", business: "Garage", name: "Springs", parent_id: "c1", sort_order: 1 },
  ];

  it("formats parent and sub-category path", () => {
    assert.equal(categoryLabel(cats[0], cats), "Garage · Parts");
    assert.equal(categoryLabel(cats[1], cats), "Garage · Parts / Springs");
  });
});