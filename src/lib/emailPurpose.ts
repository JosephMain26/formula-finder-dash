/**
 * "Purpose" line of estimate/invoice emails: what the AI is told and how its answer is cleaned.
 * Pure: the server function in emailPurpose.functions.ts only loads the data and calls the model.
 */

export const MAX_PURPOSE_EXAMPLES = 15;
const MAX_PURPOSE_LENGTH = 160;

export interface PurposeItem { item_name?: string | null; description?: string | null; qty?: number | null }
export interface PurposeExample { ai_suggestion: string; final_purpose: string; items_summary: string }

/** Short, price-free list of what the document covers ("2 × Torsion spring; Labor"). */
export function itemsSummary(items: PurposeItem[]): string {
  return items
    .map((it) => {
      const name = (it.item_name || "").trim();
      const desc = (it.description || "").replace(/\s+/g, " ").trim();
      const text = name && desc && desc !== name ? `${name} (${desc})` : name || desc;
      if (!text) return "";
      const qty = Number(it.qty) || 0;
      return qty > 1 ? `${qty} × ${text}` : text;
    })
    .filter(Boolean)
    .join("; ")
    .slice(0, 600);
}

/** Only the sends where the owner reworded the suggestion teach anything; newest first, capped. */
export function changedExamples(rows: PurposeExample[], max = MAX_PURPOSE_EXAMPLES): PurposeExample[] {
  return rows
    .filter((r) => r.final_purpose.trim() && r.final_purpose.trim() !== r.ai_suggestion.trim())
    .slice(0, max);
}

/** One short phrase: first line only, no quotes, no closing full stop, lower-case start, capped. */
export function cleanPurpose(raw: string): string {
  let s = (raw || "").split("\n").map((l) => l.trim()).find(Boolean) || "";
  s = s.replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, "").replace(/^this (estimate|invoice) is for\s+/i, "").replace(/[.\s]+$/, "").trim();
  if (s.length > MAX_PURPOSE_LENGTH) s = s.slice(0, MAX_PURPOSE_LENGTH).replace(/\s+\S*$/, "");
  return s;
}

export function buildPurposePrompt(input: {
  kind: string; itemsSummary: string; notes?: string | null; jobType?: string | null; jobNotes?: string | null;
  examples: PurposeExample[];
}): { system: string; user: string } {
  const doc = input.kind === "invoice" ? "invoice" : "estimate";
  const system =
    `You write the purpose of a field-service ${doc} for the email that sends it to the client. ` +
    `Reply with one short phrase (about 5 to 14 words) that completes the sentence "This ${doc} is for ...", ` +
    'for example "replacing the broken torsion spring on your garage door". ' +
    "Speak to the client (\"your\"), start with a lower-case verb ending in -ing, and leave out prices, names, quotes and the closing full stop. " +
    "Use only the work described; do not invent details. Reply with the phrase only." +
    (input.examples.length
      ? " The owner has reworded earlier suggestions; match the wording and length of the owner's versions below."
      : "");
  const examples = changedExamples(input.examples)
    .map((e, i) => `${i + 1}. Items: ${e.items_summary || "(none)"}\n   Suggested: ${e.ai_suggestion || "(nothing)"}\n   Owner wrote: ${e.final_purpose}`)
    .join("\n");
  const user =
    (examples ? `Earlier examples:\n${examples}\n\n` : "") +
    `This ${doc}:\n- Line items: ${input.itemsSummary || "(none)"}\n- Notes: ${(input.notes || "").trim().slice(0, 800) || "(none)"}\n` +
    `- Job type: ${(input.jobType || "").trim() || "(none)"}\n- Job notes: ${(input.jobNotes || "").trim().slice(0, 800) || "(none)"}`;
  return { system, user };
}
