import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { isDoubleTap } from "./doubleTap";

describe("double-tap detection", () => {
  const first = { t: 1000, x: 100, y: 100 };
  it("two taps within 300ms and under 20px apart are a double-tap", () => {
    assert.equal(isDoubleTap(first, { t: 1250, x: 110, y: 105 }), true);
    assert.equal(isDoubleTap(first, { t: 1300, x: 100, y: 100 }), true);
  });
  it("a slow second tap is not", () => {
    assert.equal(isDoubleTap(first, { t: 1301, x: 100, y: 100 }), false);
  });
  it("a second tap 20px or more away is not", () => {
    assert.equal(isDoubleTap(first, { t: 1100, x: 120, y: 100 }), false);
    assert.equal(isDoubleTap(first, { t: 1100, x: 115, y: 115 }), false);
  });
  it("a first tap alone is not", () => {
    assert.equal(isDoubleTap(null, first), false);
  });
});
