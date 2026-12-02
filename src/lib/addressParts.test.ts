import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { extractCity, extractZip } from "./addressParts";

// Addresses below are the shapes actually typed into job submissions.
describe("extractZip", () => {
  it("reads the ZIP at the end of an address", () => {
    assert.equal(extractZip("1310 Desoto Falls Ct SW, Atlanta, GA 30311"), "30311");
    assert.equal(extractZip("5130 Saxon Way, Cumming 30028"), "30028");
    assert.equal(extractZip("30 Heritage Keep Covington ga 30016"), "30016");
    assert.equal(extractZip("7046 Elmwood Ridge Ct, Atlanta, GA 30340, USA"), "30340");
  });

  it("returns nothing when the address has no ZIP", () => {
    assert.equal(extractZip("1269 Kendrick Road, Brookhaven"), "");
    assert.equal(extractZip(""), "");
    assert.equal(extractZip(null), "");
  });

  it("does not read a 5-digit house number as a ZIP", () => {
    assert.equal(extractZip("12345 Main St, Atlanta, GA"), "");
  });
});

describe("extractCity", () => {
  it("reads the city from a comma-separated address", () => {
    assert.equal(extractCity("1310 Desoto Falls Ct SW, Atlanta, GA 30311"), "Atlanta");
    assert.equal(extractCity("124 Senna St, Marietta, Georgia 30064"), "Marietta");
    assert.equal(extractCity("1135 Secret Cove Drive Northeast, Sugar Hill, GA 30518"), "Sugar Hill");
    assert.equal(extractCity("7046 Elmwood Ridge Ct, Atlanta, GA 30340, USA"), "Atlanta");
  });

  it("reads the city when the state or commas are missing", () => {
    assert.equal(extractCity("5130 Saxon Way, Cumming 30028"), "Cumming");
    assert.equal(extractCity("2798 Snapfinger Manor, Decatur 30035"), "Decatur");
    assert.equal(extractCity("1383 varner rd marietta, ga 30062"), "Marietta");
    assert.equal(extractCity("30 Heritage Keep Covington ga 30016"), "Covington");
    assert.equal(extractCity("192 bellewood oak drive. Tucker ga 30084"), "Tucker");
    assert.equal(extractCity("3086 Balearic Dr SE Marietta 30067"), "Marietta");
  });

  it("keeps a two-word city that only looks like a street suffix", () => {
    assert.equal(extractCity("4555 Windsor Park Pl NE, Atlanta, GA 30342"), "Atlanta");
    assert.equal(extractCity("1269 Kendrick Road, Brookhaven GA 30319"), "Brookhaven");
  });

  it("returns nothing when the city cannot be told from the street", () => {
    assert.equal(extractCity("1269 Kendrick Road"), "");
    assert.equal(extractCity(""), "");
    assert.equal(extractCity(undefined), "");
  });
});
