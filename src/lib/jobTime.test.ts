import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { dateInZone, zonedDateTimeToUtcMs } from "./jobTime";

const iso = (ms: number | null) => (ms == null ? null : new Date(ms).toISOString());

describe("job date and time in New York", () => {
  it("is 4 hours behind UTC in summer", () => {
    assert.equal(iso(zonedDateTimeToUtcMs("2026-07-15", "09:00:00")), "2026-07-15T13:00:00.000Z");
  });

  it("is 5 hours behind UTC in winter", () => {
    assert.equal(iso(zonedDateTimeToUtcMs("2026-01-15", "09:00:00")), "2026-01-15T14:00:00.000Z");
    assert.equal(iso(zonedDateTimeToUtcMs("2026-12-27", "20:30")), "2026-12-28T01:30:00.000Z");
  });

  it("handles the days the clocks change", () => {
    assert.equal(iso(zonedDateTimeToUtcMs("2026-03-08", "09:00:00")), "2026-03-08T13:00:00.000Z");
    assert.equal(iso(zonedDateTimeToUtcMs("2026-11-01", "09:00:00")), "2026-11-01T14:00:00.000Z");
  });

  it("defaults to 9am and rejects bad input", () => {
    assert.equal(iso(zonedDateTimeToUtcMs("2026-07-15", null)), "2026-07-15T13:00:00.000Z");
    assert.equal(zonedDateTimeToUtcMs("soon", "09:00"), null);
  });

  it("uses the New York calendar date for the job date range", () => {
    // 02:00 UTC is still the previous evening in New York, summer and winter.
    assert.equal(dateInZone(Date.UTC(2026, 0, 16, 2, 0)), "2026-01-15");
    assert.equal(dateInZone(Date.UTC(2026, 6, 16, 2, 0)), "2026-07-15");
    assert.equal(dateInZone(Date.UTC(2026, 6, 16, 5, 0)), "2026-07-16");
  });
});
