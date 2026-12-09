import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  accountLabel, matchAccount, matchProductBySku, matchVendor, pctChange, priceChanged,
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
