import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { statusTone } from "./statusTone";

describe("statusTone", () => {
  it("maps the branded statuses to their tone", () => {
    assert.equal(statusTone("New"), "new");
    assert.equal(statusTone("Scheduled"), "new");
    assert.equal(statusTone("In Progress"), "progress");
    assert.equal(statusTone("in-progress"), "progress");
    assert.equal(statusTone("Completed"), "done");
    assert.equal(statusTone("paid"), "done");
    assert.equal(statusTone("Payment Due"), "new");
    assert.equal(statusTone("Partially paid"), "pending");
    assert.equal(statusTone("Payment Overdue"), "danger");
    assert.equal(statusTone("Pending"), "pending");
    assert.equal(statusTone("Overdue"), "danger");
    assert.equal(statusTone("Cancelled"), "danger");
    assert.equal(statusTone("canceled"), "danger");
  });

  it("leaves other statuses to their own colour", () => {
    assert.equal(statusTone("Quote"), null);
    assert.equal(statusTone("unpaid"), null);
    assert.equal(statusTone(""), null);
    assert.equal(statusTone(null), null);
  });
});
