import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { buildPurposePrompt, changedExamples, cleanPurpose, itemsSummary } from "./emailPurpose";

describe("email purpose suggestion", () => {
  it("summarises line items without prices", () => {
    assert.equal(
      itemsSummary([
        { item_name: "Torsion spring", description: "0.250 x 2", qty: 2 },
        { item_name: "", description: "Labor", qty: 1 },
        { item_name: " ", description: "", qty: 3 },
      ]),
      "2 × Torsion spring (0.250 x 2); Labor",
    );
  });

  it("cleans the model's answer to one short phrase", () => {
    assert.equal(cleanPurpose('"This estimate is for replacing the broken spring."\nExtra line'), "replacing the broken spring");
    assert.equal(cleanPurpose("   "), "");
    assert.ok(cleanPurpose("word ".repeat(100)).length <= 160);
  });

  it("learns only from sends where the suggestion was changed, at most 15", () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({
      ai_suggestion: `s${i}`, final_purpose: i % 2 ? `s${i}` : `mine ${i}`, items_summary: "Spring",
    }));
    const used = changedExamples(rows);
    assert.equal(used.length, 15);
    assert.ok(used.every((r) => r.final_purpose.startsWith("mine")));
    assert.equal(used[0]?.final_purpose, "mine 0");
  });

  it("passes the document and the owner's examples to the model", () => {
    const { system, user } = buildPurposePrompt({
      kind: "estimate", itemsSummary: "Torsion spring", notes: "Door stuck", jobType: "Spring repair", jobNotes: "Left side",
      examples: [
        { ai_suggestion: "fixing a spring", final_purpose: "replacing your broken spring", items_summary: "Spring" },
        { ai_suggestion: "same", final_purpose: "same", items_summary: "Opener" },
      ],
    });
    assert.ok(system.includes("This estimate is for"));
    assert.ok(user.includes("Owner wrote: replacing your broken spring"));
    assert.ok(!user.includes("Opener"));
    assert.ok(user.includes("Torsion spring") && user.includes("Door stuck") && user.includes("Spring repair") && user.includes("Left side"));
  });
});
