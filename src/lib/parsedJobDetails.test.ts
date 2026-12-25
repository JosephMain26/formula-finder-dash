import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { parsedJobDetails, newClientDefaults } from "./parsedJobDetails";

describe("parsed job details", () => {
  it("puts the reference in visible PO and does not add reference or customer to notes", () => {
    assert.deepEqual(parsedJobDetails({ job_ref: "#WO-12345", customer_name: "Dana Smith", notes: "Repair opener" }), {
      po_number: "WO-12345", show_po_number: true, customerNameParsed: "Dana Smith", notes: "Repair opener",
    });
  });
  it("keeps PO hidden when no reference is present", () => {
    assert.equal(parsedJobDetails({}).show_po_number, false);
    assert.equal(parsedJobDetails({}).notes, "");
  });
  it("prefills the editable client name, phone and address", () => {
    assert.deepEqual(newClientDefaults(" John Smith ", "5551234567", "123 Main St"), {
      name: "John Smith", phone: "5551234567", address: "123 Main St", email: "", notes: "",
    });
  });
});