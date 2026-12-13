import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { isPreviewHost } from "./pwa";

describe("isPreviewHost", () => {
  it("refuses editor previews", () => {
    assert.equal(isPreviewHost("id-preview--4cb4e9e4-f9f8-4c6c-8feb-d039de612a19.lovable.app"), true);
    assert.equal(isPreviewHost("preview-2--shop.lovable.app"), true);
    assert.equal(isPreviewHost("abc.lovableproject.com"), true);
  });
  it("allows the published site and custom domains", () => {
    assert.equal(isPreviewHost("formula-finder-dash.lovable.app"), false);
    assert.equal(isPreviewHost("leadz.gedatajob.com"), false);
    assert.equal(isPreviewHost("preview-v2--shop.example.com"), false);
  });
});
