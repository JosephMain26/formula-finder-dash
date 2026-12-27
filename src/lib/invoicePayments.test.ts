import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { invoiceBalance, latestPayment, paymentStatus } from "./invoicePayments";

const base = {
  deposit_enabled: false, deposit_type: "percent" as const, deposit_value: 50,
  deposit_paid: false, deposit_paid_at: null, deposit_payment_method: null, amount_paid: 0,
};
const inv = { kind: "invoice", status: "unpaid", due_date: "2026-12-31" };
const today = "2026-12-27";

describe("invoiceBalance", () => {
  it("subtracts recorded payments from the total", () => {
    assert.deepEqual(invoiceBalance({ ...base, amount_paid: 300 }, 1000, 300), { earlier: 0, payments: 300, paid: 300, balance: 700 });
  });
  it("keeps a deposit stored on the invoice and adds payments on top", () => {
    const b = invoiceBalance({ ...base, deposit_enabled: true, deposit_paid: true, amount_paid: 700 }, 1000, 200);
    assert.deepEqual(b, { earlier: 500, payments: 200, paid: 700, balance: 300 });
  });
  it("counts a deposit received on the linked job even when the invoice never stored it", () => {
    const b = invoiceBalance({ ...base, amount_paid: 300 }, 1000, 300, { deposit_received: true, deposit_amount: 400 });
    assert.deepEqual(b, { earlier: 400, payments: 300, paid: 700, balance: 300 });
  });
  it("treats an invoice marked paid before payments existed as paid", () => {
    assert.equal(invoiceBalance({ ...base, amount_paid: 1000 }, 1000, 0).balance, 0);
  });
});

describe("paymentStatus", () => {
  const st = (paid: number, balance: number, doc = inv) => paymentStatus(doc, { paid, balance }, today);
  it("is Paid when nothing is owed", () => assert.equal(st(1000, 0), "Paid"));
  it("is Payment Due when nothing is paid and the due date has not passed", () => assert.equal(st(0, 1000), "Payment Due"));
  it("is Partially paid when some is paid and the due date has not passed", () => assert.equal(st(300, 700), "Partially paid"));
  it("is Payment Overdue after the due date, even when partly paid", () => {
    assert.equal(st(300, 700, { ...inv, due_date: "2026-12-26" }), "Payment Overdue");
    assert.equal(st(0, 1000, { ...inv, due_date: "2026-12-26" }), "Payment Overdue");
  });
  it("is not overdue on the due date itself, and Paid wins over a passed due date", () => {
    assert.equal(st(0, 1000, { ...inv, due_date: today }), "Payment Due");
    assert.equal(st(1000, 0, { ...inv, due_date: "2026-01-01" }), "Paid");
  });
  it("leaves drafts, void invoices and estimates with their own status", () => {
    assert.equal(st(0, 1000, { ...inv, status: "draft" }), null);
    assert.equal(st(0, 1000, { ...inv, status: "void" }), null);
    assert.equal(st(0, 1000, { ...inv, kind: "estimate" }), null);
  });
});

describe("latestPayment", () => {
  it("picks the newest date, then the newest entry", () => {
    const p = latestPayment([
      { id: "a", amount: 1, method: "Cash", paid_at: "2026-12-01", created_at: "2026-12-01T10:00:00Z" },
      { id: "b", amount: 1, method: "Check", paid_at: "2026-12-05", created_at: "2026-12-05T10:00:00Z" },
      { id: "c", amount: 1, method: "Zelle", paid_at: "2026-12-05", created_at: "2026-12-05T12:00:00Z" },
    ]);
    assert.equal(p?.id, "c");
  });
});
