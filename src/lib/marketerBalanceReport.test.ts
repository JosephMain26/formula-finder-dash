import { describe, it as test } from "node:test";
import { strict as assert } from "node:assert";
import type { MarketerBalanceRow } from "./marketerBalance";
import {
  DEFAULT_MARKETER_BALANCE_COLUMNS,
  MARKETER_BALANCE_COLUMNS,
  marketerBalanceCellValue,
} from "./marketerBalanceReport";

const row = {
  job: {
    job_date: "2026-11-17",
    job_type: "Repair",
    address: "5130 Saxon Way, Cumming 30028",
    price: 300,
    marketer_collected: false,
  },
  earned: 100,
  collectedByMarketer: 0,
  net: 100,
} as MarketerBalanceRow;

describe("Marketer balance report address columns", () => {
  test("City and Zip code use the job address and stay off by default", () => {
    assert.equal(marketerBalanceCellValue(row, "city"), "Cumming");
    assert.equal(marketerBalanceCellValue(row, "zip"), "30028");
    assert.equal(DEFAULT_MARKETER_BALANCE_COLUMNS.includes("city"), false);
    assert.equal(DEFAULT_MARKETER_BALANCE_COLUMNS.includes("zip"), false);
    assert.equal(MARKETER_BALANCE_COLUMNS.some((c) => c.key === "city" && c.label === "City"), true);
    assert.equal(MARKETER_BALANCE_COLUMNS.some((c) => c.key === "zip" && c.label === "Zip code"), true);
  });

  test("missing address values use the report placeholder", () => {
    const missing = { ...row, job: { ...row.job, address: null } } as MarketerBalanceRow;
    assert.equal(marketerBalanceCellValue(missing, "city"), "—");
    assert.equal(marketerBalanceCellValue(missing, "zip"), "—");
  });
});
