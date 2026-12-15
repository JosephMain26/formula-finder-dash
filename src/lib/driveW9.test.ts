import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { DRIVE_MAX_BYTES, driveCopyFileName, driveFileProblem, driveListQuery, safeW9FileName } from "./driveW9";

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

describe("driveCopyFileName", () => {
  it("prefixes the original file name with the contact name", () => {
    assert.equal(driveCopyFileName("W9.pdf", "Sweet Home Garage Doors"), "Sweet Home Garage Doors - W9.pdf");
  });
  it("keeps the original name when there is no contact name", () => {
    assert.equal(driveCopyFileName("W9.pdf"), "W9.pdf");
    assert.equal(driveCopyFileName("W9.pdf", "   "), "W9.pdf");
  });
  it("does not repeat a name the file already starts with", () => {
    assert.equal(driveCopyFileName("sweet home garage doors w9.pdf", "Sweet Home Garage Doors"), "sweet home garage doors w9.pdf");
  });
  it("removes slashes and line breaks", () => {
    assert.equal(driveCopyFileName("scan/2026\nw9.pdf", "A/B Doors"), "A B Doors - scan 2026 w9.pdf");
  });
  it("falls back to W9 for an empty file name", () => {
    assert.equal(driveCopyFileName("", "Amarr"), "Amarr - W9");
  });
});

describe("driveListQuery foldersOnly", () => {
  it("lists folders only", () => {
    const q = driveListQuery({ foldersOnly: true });
    assert.ok(q.includes("application/vnd.google-apps.folder"));
    assert.ok(!q.includes("application/pdf"));
  });
});
