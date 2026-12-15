import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { DRIVE_MAX_BYTES, driveFileProblem, driveListQuery, safeW9FileName } from "./driveW9";

describe("driveFileProblem", () => {
  it("accepts PDFs and images up to 15 MB", () => {
    assert.equal(driveFileProblem({ mimeType: "application/pdf", size: DRIVE_MAX_BYTES }), null);
    assert.equal(driveFileProblem({ mimeType: "image/jpeg", size: 1234 }), null);
  });
  it("rejects files over 15 MB", () => {
    assert.match(driveFileProblem({ mimeType: "application/pdf", size: DRIVE_MAX_BYTES + 1 }) ?? "", /15 MB/);
  });
  it("rejects anything that is not a PDF or image", () => {
    assert.match(driveFileProblem({ mimeType: "application/vnd.google-apps.document", size: 10 }) ?? "", /PDF or image/);
    assert.match(driveFileProblem({ mimeType: "application/zip", size: 10 }) ?? "", /PDF or image/);
  });
});

describe("driveListQuery", () => {
  it("lists one folder when there is no search", () => {
    assert.ok(driveListQuery({}).includes("'root' in parents"));
    assert.ok(driveListQuery({ folderId: "abc123" }).includes("'abc123' in parents"));
  });
  it("searches by name and escapes quotes", () => {
    const q = driveListQuery({ search: "O'Brien w9", folderId: "abc123" });
    assert.ok(q.includes("name contains 'O\\'Brien w9'"));
    assert.ok(!q.includes("in parents"));
  });
  it("only folders, PDFs and images, never trashed", () => {
    const q = driveListQuery({});
    assert.ok(q.includes("trashed = false"));
    assert.ok(q.includes("application/pdf"));
    assert.ok(q.includes("image/"));
  });
});

describe("safeW9FileName", () => {
  it("keeps storage-safe characters", () => {
    assert.equal(safeW9FileName("W-9 (Amarr).pdf"), "W-9__Amarr_.pdf");
    assert.equal(safeW9FileName(""), "w9");
  });
});
