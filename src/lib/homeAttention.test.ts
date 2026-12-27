import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { attentionCounts, needsAttention, type AttentionDoc } from "./homeAttention";

const doc = (over: Partial<AttentionDoc>): AttentionDoc =>
  ({ kind: "estimate", status: "draft", due_date: null, deposit_enabled: false, deposit_paid: false, job_id: null, ...over });
const TODAY = "2026-12-21";

describe("needs attention", () => {
  it("counts sent estimates as waiting for signature", () => {
    assert.equal(needsAttention(doc({ status: "sent" }), "awaiting", TODAY), true);
    assert.equal(needsAttention(doc({ status: "approved" }), "awaiting", TODAY), false);
    assert.equal(needsAttention(doc({ kind: "invoice", status: "sent" }), "awaiting", TODAY), false);
  });

  it("counts unpaid invoices past their due date as overdue", () => {
    assert.equal(needsAttention(doc({ kind: "invoice", status: "unpaid", due_date: "2026-12-20" }), "overdue", TODAY), true);
    assert.equal(needsAttention(doc({ kind: "invoice", status: "unpaid", due_date: TODAY }), "overdue", TODAY), false);
    assert.equal(needsAttention(doc({ kind: "invoice", status: "paid", due_date: "2026-12-01" }), "overdue", TODAY), false);
    assert.equal(needsAttention(doc({ kind: "invoice", status: "unpaid" }), "overdue", TODAY), false);
    assert.equal(needsAttention(doc({ kind: "invoice", status: "unpaid", due_date: "2026-12-20", balance: 0 }), "overdue", TODAY), false);
    assert.equal(needsAttention(doc({ kind: "invoice", status: "paid", due_date: "2026-12-20", balance: 40 }), "overdue", TODAY), true);
    assert.equal(needsAttention(doc({ kind: "invoice", status: "draft", due_date: "2026-12-20", balance: 40 }), "overdue", TODAY), false);
  });

  it("counts requested deposits that nobody has paid, on the document or on its job", () => {
    const open = doc({ status: "approved", deposit_enabled: true, job_id: "j1" });
    assert.equal(needsAttention(open, "deposit", TODAY), true);
    assert.equal(needsAttention(open, "deposit", TODAY, new Set(["j1"])), false);
    assert.equal(needsAttention({ ...open, deposit_paid: true }, "deposit", TODAY), false);
    assert.equal(needsAttention({ ...open, status: "draft" }, "deposit", TODAY), false);
    assert.equal(needsAttention({ ...open, status: "invoiced" }, "deposit", TODAY), false);
    assert.equal(needsAttention({ ...open, deposit_enabled: false }, "deposit", TODAY), false);
  });

  it("adds them up", () => {
    const docs = [
      doc({ status: "sent" }),
      doc({ status: "sent", deposit_enabled: true }),
      doc({ kind: "invoice", status: "unpaid", due_date: "2026-11-01" }),
    ];
    assert.deepEqual(attentionCounts(docs, TODAY), { awaiting: 2, overdue: 1, deposit: 1 });
  });
});
