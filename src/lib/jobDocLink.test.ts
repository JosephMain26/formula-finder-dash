import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { buildJobLines, docToJobPrefill, fitToJobPrice, jobToDocFields, type DraftLine } from "./jobDocLink";

const total = (ls: DraftLine[]) => Math.round(ls.reduce((s, l) => s + l.qty * l.unit_price, 0) * 100) / 100;
const sender = { id: "s1", name: "Hero Garage Door", phone: "555", email: null, address: null, website: null };

describe("jobToDocFields", () => {
  it("fills client, phone, address, date, notes with PO, and the matching sender", () => {
    const f = jobToDocFields(
      { client_id: "c1", phone_no: "111", address: "1 Main St", job_date: "2026-12-01", notes: "Gate code 12", po_number: "PO-9", company_1: "hero garage door " },
      { id: "c1", name: "Dana", phone: "999", email: "d@x.com", address: "Old addr" },
      [sender],
    );
    assert.equal(f.client_id, "c1");
    assert.equal(f.client_name, "Dana");
    assert.equal(f.client_phone, "111");
    assert.equal(f.client_address, "1 Main St");
    assert.equal(f.issue_date, "2026-12-01");
    assert.equal(f.notes, "Gate code 12\nPO #: PO-9");
    assert.equal(f.sender?.id, "s1");
  });
  it("leaves the sender empty when no profile has the job's company name", () => {
    assert.equal(jobToDocFields({ company_1: "Other Co" }, null, [sender]).sender, null);
  });
});

describe("fitToJobPrice", () => {
  it("adjusts the service line, never the matched product", () => {
    const out = fitToJobPrice(
      [{ description: "Torsion spring", qty: 2, unit_price: 80, product_id: "p1" }, { description: "Spring repair", qty: 1, unit_price: 100, product_id: null }],
      450,
    );
    assert.equal(out[0]?.unit_price, 80);
    assert.equal(out[1]?.unit_price, 290);
    assert.equal(total(out), 450);
  });
  it("scales product prices only when there is no service line", () => {
    const out = fitToJobPrice([{ description: "Opener", qty: 1, unit_price: 400, product_id: "p1" }, { description: "Remote", qty: 2, unit_price: 50, product_id: "p2" }], 300);
    assert.equal(total(out), 300);
  });
  it("leaves the lines alone when the job has no price", () => {
    const lines = [{ description: "Opener", qty: 1, unit_price: 400, product_id: "p1" }];
    assert.deepEqual(fitToJobPrice(lines, null), lines);
  });
});

describe("buildJobLines", () => {
  it("falls back to one job-type line at the job price", () => {
    assert.deepEqual(buildJobLines(null, { job_type: "Spring repair", price: 350 }, []), [
      { description: "Spring repair", qty: 1, unit_price: 350, product_id: null },
    ]);
  });
  it("uses the catalog price for matched products and drops unknown product ids", () => {
    const out = buildJobLines(
      [{ description: "spring", qty: 1, unit_price: 5, product_id: "p1" }, { description: "Labor", qty: 1, unit_price: 0, product_id: "nope" }],
      { job_type: "Repair", price: 200 },
      [{ id: "p1", name: "Torsion spring", unit_price: 80 }],
    );
    assert.deepEqual(out, [
      { description: "Torsion spring", qty: 1, unit_price: 80, product_id: "p1" },
      { description: "Labor", qty: 1, unit_price: 120, product_id: null },
    ]);
  });
});

describe("docToJobPrefill", () => {
  it("maps the document to the new-job form", () => {
    assert.deepEqual(
      docToJobPrefill(
        { client_id: "c1", client_phone: "111", client_address: "1 Main St", issue_date: "2026-12-01", total: 450, notes: "Call first" },
        { name: "Spring repair", description: "two springs" },
      ),
      { client_id: "c1", phone_no: "111", address: "1 Main St", job_date: "2026-12-01", price: "450", job_type: "Spring repair", notes: "Call first" },
    );
  });
});
