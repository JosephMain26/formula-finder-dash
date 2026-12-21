import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { isLightOnlyPath, normalizeTheme, wantsDark } from "./theme";

describe("theme choice", () => {
  it("defaults to System when nothing valid is saved", () => {
    assert.equal(normalizeTheme(undefined), "system");
    assert.equal(normalizeTheme("purple"), "system");
    assert.equal(normalizeTheme("dark"), "dark");
    assert.equal(normalizeTheme("light"), "light");
  });

  it("Light and Dark ignore the device setting; System follows it", () => {
    assert.equal(wantsDark("light", true, "/"), false);
    assert.equal(wantsDark("dark", false, "/"), true);
    assert.equal(wantsDark("system", true, "/"), true);
    assert.equal(wantsDark("system", false, "/"), false);
  });

  it("keeps customer-facing estimate/invoice pages light", () => {
    assert.equal(isLightOnlyPath("/sign/abc123"), true);
    assert.equal(isLightOnlyPath("/signup"), false);
    assert.equal(wantsDark("dark", true, "/sign/abc123"), false);
  });

  it("keeps printing light", () => {
    assert.equal(wantsDark("dark", true, "/billing", true), false);
  });
});
