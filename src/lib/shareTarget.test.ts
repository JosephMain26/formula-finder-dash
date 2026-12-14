import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { joinShared, sharedFromSearch, SHARE_MAX_CHARS } from "./shareTarget";

describe("joinShared", () => {
  it("joins title, text and url on separate lines", () => {
    assert.equal(joinShared({ title: "New lead", text: "John 555-1234", url: "https://x.test/a" }), "New lead\nJohn 555-1234\nhttps://x.test/a");
  });
  it("skips blanks and parts already inside the text", () => {
    assert.equal(joinShared({ title: "", text: "See https://x.test/a", url: "https://x.test/a" }), "See https://x.test/a");
    assert.equal(joinShared({ title: "Hello", text: "Hello there", url: null }), "Hello there");
    assert.equal(joinShared({}), "");
  });
  it("caps the message at the Parse message limit", () => {
    assert.equal(joinShared({ text: "a".repeat(SHARE_MAX_CHARS + 50) }).length, SHARE_MAX_CHARS);
  });
});

describe("sharedFromSearch", () => {
  it("reads the share-target query string", () => {
    assert.equal(sharedFromSearch("?title=Job&text=123%20Main%20St&url="), "Job\n123 Main St");
  });
});
