import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { computeDeposit, depositSummary } from "./deposit";

describe("computeDeposit", () => {
  it("50% of 1000 is 500 with a 500 balance", () => {
    assert.deepEqual(computeDeposit(1000, "percent", 50), { deposit: 500, balance: 500 });
  });
  it("fixed 300 of 1000 leaves a 700 balance", () => {
    assert.deepEqual(computeDeposit(1000, "amount", 300), { deposit: 300, balance: 700 });
  });
  it("never asks for more than the total", () => {
    assert.deepEqual(computeDeposit(200, "amount", 300), { deposit: 200, balance: 0 });
  });
});

describe("depositSummary", () => {
  const base = {
    deposit_enabled: true, deposit_type: "percent" as const, deposit_value: 50,
    deposit_paid: false, deposit_paid_at: null, deposit_payment_method: null, amount_paid: 0,
  };
  it("shows the deposit as paid when the linked job already received it", () => {
    const s = depositSummary(base, 1000, { deposit_received: true, deposit_amount: 400, deposit_date: "2026-12-01" });
    assert.equal(s.paid, true);
    assert.equal(s.paidAmount, 400);
    assert.equal(s.paidAt, "2026-12-01");
    assert.equal(s.balance, 600);
  });
  it("is hidden when no deposit is requested or paid", () => {
    assert.equal(depositSummary({ ...base, deposit_enabled: false }, 1000).show, false);
  });
});
