import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  accountLabel, collapseSwaps, findDuplicateOrder, matchAccount, matchProductBySku, matchSupplierAccount, pickCategory, matchVendor, orderKey,
  pctChange, priceChanged,
} from "./expenseMatch";

const vendors = [
  { id: "amarr", name: "Amarr", aliases: ["AMARR", "Amarr Garage Doors", "Amarr / Atlanta Door Center", "Atlanta Door Center", "Amarr Company"] },
  { id: "idn", name: "IDN", aliases: ["IDN-Armstrong's Inc.", "IDN Armstrong", "Armstrong's Inc"] },
  { id: "sdt", name: "Southeast Door Technologies", aliases: [] },
];
const accounts = [
  { id: "pro", name: "Amarr - Pro Garage Doors LLC", number: "992558" },
  { id: "hero", name: "Amarr - Hero Garage Door", number: "1047294" },
  { id: "fuel", name: "Fuel", number: null },
];

describe("vendor matching", () => {
  it("matches the name or any alias ignoring case, punctuation and Inc/LLC/Co", () => {
    assert.equal(matchVendor(vendors, "Atlanta Door Center")?.id, "amarr");
    assert.equal(matchVendor(vendors, "IDN-ARMSTRONG'S, INC")?.id, "idn");
    assert.equal(matchVendor(vendors, "Amarr Co.")?.id, "amarr");
  });
  it("matches anything containing the vendor name", () => {
    assert.equal(matchVendor(vendors, "Entrematic Amarr of Atlanta LLC")?.id, "amarr");
    assert.equal(matchVendor(vendors, "IDN Hardware Sales")?.id, "idn");
  });
  it("returns nothing for an unknown supplier, so a new vendor is created", () => {
    assert.equal(matchVendor(vendors, "Clopay Building Products"), null);
    assert.equal(matchVendor(vendors, "Holidnex Supply"), null);
  });
});

describe("category vs supplier account", () => {
  const all = [
    { id: "parts", name: "Parts & Materials", kind: "category" },
    { id: "tools", name: "Tools & Equipment", kind: "category", number: "992558" },
    { id: "amarr-pro", name: "Amarr - Pro Garage Doors LLC", number: "992558", kind: "supplier_account", vendor_id: "amarr" },
    { id: "amarr-hero", name: "Amarr - Hero Garage Door", number: "1047294", kind: "supplier_account", vendor_id: "amarr" },
    { id: "thd", name: "THD - ExpertUS", number: "General", kind: "supplier_account", vendor_id: "thd" },
  ];
  it("matches the printed number among supplier accounts only, never a category", () => {
    assert.equal(matchSupplierAccount(all, "amarr", "992558", null)?.id, "amarr-pro");
    assert.equal(matchSupplierAccount(all, "amarr", null, "Parts & Materials"), null);
    assert.equal(matchSupplierAccount(all, null, null, "Tools & Equipment"), null);
  });
  it("prefers the vendor's own accounts and never name-matches another vendor's", () => {
    assert.equal(matchSupplierAccount(all, "amarr", null, "Amarr - Hero Garage Door")?.id, "amarr-hero");
    assert.equal(matchSupplierAccount(all, "thd", null, "Amarr - Hero Garage Door"), null);
    assert.equal(matchSupplierAccount(all, "thd", "1047294", null)?.id, "amarr-hero");
  });
  it("defaults the category to Parts & Materials, Tools & Equipment only when read as tools", () => {
    assert.equal(pickCategory(all, undefined)?.id, "parts");
    assert.equal(pickCategory(all, "parts_materials")?.id, "parts");
    assert.equal(pickCategory(all, "tools_equipment")?.id, "tools");
  });
});

describe("account matching", () => {
  it("uses the account number first, ignoring spaces and leading zeros", () => {
    assert.equal(matchAccount(accounts, " 00992558 ", "Amarr - Hero Garage Door")?.id, "pro");
  });
  it("falls back to the name hint when no number matches", () => {
    assert.equal(matchAccount(accounts, "555", "Fuel")?.id, "fuel");
    assert.equal(matchAccount(accounts, null, "nothing like it"), null);
  });
  it("shows the account with its number", () => {
    assert.equal(accountLabel(accounts[0]), "Amarr - Pro Garage Doors LLC #992558");
    assert.equal(accountLabel(accounts[2]), "Fuel");
  });
});

describe("product linking", () => {
  it("links when the SKU equals the product number, case-insensitive and trimmed", () => {
    const products = [{ id: "p1", sku: "AST2252028LH" }, { id: "p2", sku: null }];
    assert.equal(matchProductBySku(products, " ast2252028lh ")?.id, "p1");
    assert.equal(matchProductBySku(products, "AST2252028"), null);
    assert.equal(matchProductBySku(products, ""), null);
  });
});

describe("price change", () => {
  it("alerts only when the price differs by more than $0.01", () => {
    assert.equal(priceChanged(3.52, 3.53), false);
    assert.equal(priceChanged(3.52, 3.54), true);
    assert.equal(priceChanged(3.52, 3.4), true);
    assert.equal(pctChange(4, 5), 25);
  });
});

describe("duplicate orders", () => {
  it("gives every document of one order the same key", () => {
    assert.equal(orderKey("11674557 SO"), "11674557");
    assert.equal(orderKey("11674557"), "11674557");
    assert.equal(orderKey("11674557-00"), "11674557");
    assert.equal(orderKey("A-123"), null);
    assert.equal(orderKey(null), null);
  });
  const existing = [
    { id: "ack", vendor_id: "amarr", invoice_number: "11674557 SO", total: 900, invoice_date: "2026-12-01" },
    { id: "idn1", vendor_id: "idn", invoice_number: "11674557", total: 900, invoice_date: "2026-12-01" },
    { id: "nonum", vendor_id: "amarr", invoice_number: null, total: 120.5, invoice_date: "2026-12-03" },
  ];
  it("finds the same order number at the same vendor only", () => {
    assert.equal(findDuplicateOrder({ id: "new", vendor_id: "amarr", invoice_number: "11674557-00" }, existing)?.id, "ack");
    assert.equal(findDuplicateOrder({ id: "new", vendor_id: "sdt", invoice_number: "11674557" }, existing), null);
    assert.equal(findDuplicateOrder({ id: "ack", vendor_id: "amarr", invoice_number: "11674557" }, [existing[0]!]), null);
  });
  it("without an order number, needs the same non-zero total and invoice date", () => {
    const doc = { id: "new", vendor_id: "amarr", invoice_number: null, total: 120.5, invoice_date: "2026-12-03" };
    assert.equal(findDuplicateOrder(doc, existing)?.id, "nonum");
    assert.equal(findDuplicateOrder({ ...doc, invoice_date: "2026-12-04" }, existing), null);
    assert.equal(findDuplicateOrder({ ...doc, total: 0 }, [{ ...existing[2]!, total: 0 }]), null);
    assert.equal(findDuplicateOrder({ ...doc, vendor_id: "idn" }, existing), null);
  });
});

describe("warranty swaps", () => {
  it("turns a returned + shipped pair into one $0 line", () => {
    const out = collapseSwaps([
      { product_number: "60592725", description: "Return bad opener case # 0045871", quantity: -1, unit_price: 259.59, line_total: -259.59 },
      { product_number: "60592725", description: "Opener", quantity: 1, unit_price: 259.59, line_total: 259.59 },
    ]);
    assert.equal(out.length, 1);
    assert.equal(out[0]?.quantity, 1);
    assert.equal(out[0]?.unit_price, 0);
    assert.equal(out[0]?.line_total, 0);
    assert.equal(out[0]?.description, "Opener — warranty swap (returned defective, case #0045871)");
  });
  it("matches by description when there is no product number, and leaves other lines alone", () => {
    const out = collapseSwaps([
      { description: "Torsion spring", quantity: 2, unit_price: 40, line_total: 80 },
      { description: "Logic board", quantity: 1, unit_price: 90, line_total: 90 },
      { description: "DEFECTIVE logic board - returned", quantity: -1, unit_price: 90, line_total: -90 },
      { description: "Credit", quantity: -1, unit_price: 10, line_total: -10 },
    ]);
    assert.deepEqual(out.map((l) => [l.description, l.quantity, l.line_total]), [
      ["Torsion spring", 2, 80],
      ["Logic board — warranty swap (returned defective)", 1, 0],
      ["Credit", -1, -10],
    ]);
  });
});
