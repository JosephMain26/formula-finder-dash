// Pure rules for picking a W-9 from Google Drive (shared by the picker and the server functions).
export const DRIVE_MAX_BYTES = 15 * 1024 * 1024;
export const DRIVE_PAGE_SIZE = 25;
export const DRIVE_FOLDER_TYPE = "application/vnd.google-apps.folder";
/** Files larger than this are stored but not read automatically (the W-9 reader's own limit). */
export const W9_READ_MAX_BYTES = 10 * 1024 * 1024;

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string | null;
  size: number | null;
}

export function isDriveFolder(mimeType: string): boolean {
  return mimeType === DRIVE_FOLDER_TYPE;
}

export function isAllowedDriveType(mimeType: string): boolean {
  return mimeType === "application/pdf" || mimeType.startsWith("image/");
}

/** Returns the message to show when a Drive file cannot be used as a W-9, or null when it can. */
export function driveFileProblem(file: { mimeType: string; size: number | null }): string | null {
  if (!isAllowedDriveType(file.mimeType)) return "Only PDF or image files can be used as a W-9.";
  if (file.size !== null && file.size > DRIVE_MAX_BYTES) return "This file is larger than 15 MB. Choose a smaller file.";
  if (file.size === 0) return "This file is empty.";
  return null;
}

function quote(value: string): string {
  return `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

/** Drive search query: folders + PDFs + images; by name everywhere when searching, else inside one folder. */
export function driveListQuery(input: { search?: string; folderId?: string; foldersOnly?: boolean }): string {
  const types = input.foldersOnly
    ? `mimeType = '${DRIVE_FOLDER_TYPE}'`
    : `(mimeType = '${DRIVE_FOLDER_TYPE}' or mimeType = 'application/pdf' or mimeType contains 'image/')`;
  const search = (input.search ?? "").trim();
  const scope = search ? `name contains ${quote(search)}` : `${quote(input.folderId || "root")} in parents`;
  return `trashed = false and ${scope} and ${types}`;
}

export function safeW9FileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "w9";
}

function cleanDriveName(value: string): string {
  // Drive accepts almost anything; drop path separators and control characters so the name stays one readable line.
  return value.replace(/[\\/\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Name of the copy saved to Google Drive: the original file name, prefixed with the
 * marketer/technician/installer name when there is one ("Sweet Home Garage Doors - W9.pdf").
 */
export function driveCopyFileName(originalName: string, entityName?: string | null): string {
  const file = cleanDriveName(originalName).slice(0, 150) || "W9";
  const owner = cleanDriveName(entityName ?? "").slice(0, 80);
  if (!owner || file.toLowerCase().startsWith(owner.toLowerCase())) return file;
  return `${owner} - ${file}`;
}

export function cleanDriveFolderName(value: string): string {
  return cleanDriveName(value).slice(0, 100);
}

export interface DriveFolderRef { id: string | null; name: string }
export const DRIVE_ROOT_FOLDER: DriveFolderRef = { id: null, name: "My Drive" };
