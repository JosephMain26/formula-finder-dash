import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { canManageW9 } from "./w9";
import {
  DRIVE_MAX_BYTES, DRIVE_PAGE_SIZE, cleanDriveFolderName, driveCopyFileName, driveFileProblem, driveListQuery, isDriveFolder,
  safeW9FileName, type DriveItem,
} from "./driveW9";

const UNAVAILABLE = "Google Drive is not connected right now. Use Upload instead, or reconnect Google Drive and try again.";
const driveId = z.string().regex(/^[A-Za-z0-9_-]{5,200}$/);

type RoleClient = { rpc: (fn: "has_role", args: { _user_id: string; _role: "admin" | "manager" }) => PromiseLike<{ data: boolean | null }> };
async function requireW9Manager(supabase: RoleClient, userId: string) {
  const [admin, manager] = await Promise.all([
    supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    supabase.rpc("has_role", { _user_id: userId, _role: "manager" }),
  ]);
  if (!canManageW9(admin.data === true, manager.data === true)) throw new Error("Only admins and managers can add W9 forms.");
}

function toItem(raw: unknown): DriveItem | null {
  const file = z.object({
    id: z.string(), name: z.string(), mimeType: z.string(),
    modifiedTime: z.string().optional(), size: z.union([z.string(), z.number()]).optional(),
  }).safeParse(raw);
  if (!file.success) return null;
  const size = file.data.size === undefined ? null : Number(file.data.size);
  return {
    id: file.data.id, name: file.data.name, mimeType: file.data.mimeType,
    modifiedTime: file.data.modifiedTime ?? null, size: size !== null && Number.isFinite(size) ? size : null,
  };
}

export type DriveListResult = { available: boolean; error: string | null; files: DriveItem[]; nextPageToken: string | null };

export const listDriveW9Files = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    search: z.string().max(200).optional(),
    folderId: driveId.optional(),
    pageToken: z.string().max(4000).optional(),
    foldersOnly: z.boolean().optional(),
  }).parse(input))
  .handler(async ({ data, context }): Promise<DriveListResult> => {
    await requireW9Manager(context.supabase, context.userId);
    const { driveFetch, DriveUnavailableError } = await import("./driveW9.server");
    try {
      const response = await driveFetch("/files", {
        q: driveListQuery({ ...(data.search ? { search: data.search } : {}), ...(data.folderId ? { folderId: data.folderId } : {}), ...(data.foldersOnly ? { foldersOnly: true } : {}) }),
        orderBy: "folder,modifiedTime desc",
        pageSize: String(DRIVE_PAGE_SIZE),
        fields: "nextPageToken,files(id,name,mimeType,modifiedTime,size)",
        supportsAllDrives: "true",
        includeItemsFromAllDrives: "true",
        ...(data.pageToken ? { pageToken: data.pageToken } : {}),
      });
      const json = (await response.json()) as { files?: unknown[]; nextPageToken?: string };
      const files = (json.files ?? []).map(toItem).filter((item): item is DriveItem => item !== null);
      return { available: true, error: null, files, nextPageToken: json.nextPageToken ?? null };
    } catch (error) {
      if (error instanceof DriveUnavailableError) return { available: false, error: UNAVAILABLE, files: [], nextPageToken: null };
      return { available: true, error: error instanceof Error ? error.message : "Could not load Google Drive.", files: [], nextPageToken: null };
    }
  });

export type DriveImportResult = { ok: true; path: string; size: number } | { ok: false; error: string };

export const importW9FromDrive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    fileId: driveId,
    entity: z.enum(["company", "installer", "technician"]),
  }).parse(input))
  .handler(async ({ data, context }): Promise<DriveImportResult> => {
    await requireW9Manager(context.supabase, context.userId);
    const { driveFetch, DriveUnavailableError } = await import("./driveW9.server");
    try {
      const metaResponse = await driveFetch(`/files/${data.fileId}`, { fields: "id,name,mimeType,modifiedTime,size", supportsAllDrives: "true" });
      const meta = toItem(await metaResponse.json());
      if (!meta || isDriveFolder(meta.mimeType)) return { ok: false, error: "Choose a PDF or image file." };
      const problem = driveFileProblem(meta);
      if (problem) return { ok: false, error: problem };

      const download = await driveFetch(`/files/${data.fileId}`, { alt: "media", supportsAllDrives: "true" });
      const declared = Number(download.headers.get("content-length") ?? "0");
      if (declared > DRIVE_MAX_BYTES) return { ok: false, error: "This file is larger than 15 MB. Choose a smaller file." };
      const bytes = await download.arrayBuffer();
      const sizeProblem = driveFileProblem({ mimeType: meta.mimeType, size: bytes.byteLength });
      if (sizeProblem) return { ok: false, error: sizeProblem };

      // Same bucket and path shape as the manual W-9 upload, written as the signed-in user so the same access rules apply.
      const path = `${data.entity}/${Date.now()}-${safeW9FileName(meta.name)}`;
      const { error } = await context.supabase.storage.from("w9-forms").upload(path, bytes, { contentType: meta.mimeType, upsert: false });
      if (error) {
        console.error(`W9 upload from Google Drive failed: ${error.message}`);
        return { ok: false, error: /size|large/i.test(error.message) ? "This file is too large to store. Choose a smaller file." : "Could not save the file. Try again." };
      }
      return { ok: true, path, size: bytes.byteLength };
    } catch (error) {
      if (error instanceof DriveUnavailableError) return { ok: false, error: UNAVAILABLE };
      return { ok: false, error: error instanceof Error ? error.message : "Could not get the file from Google Drive." };
    }
  });

export type DriveFolderResult = { ok: true; id: string; name: string } | { ok: false; error: string };

export const createDriveFolder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    name: z.string().trim().min(1).max(100),
    parentId: driveId.optional(),
  }).parse(input))
  .handler(async ({ data, context }): Promise<DriveFolderResult> => {
    await requireW9Manager(context.supabase, context.userId);
    const name = cleanDriveFolderName(data.name);
    if (!name) return { ok: false, error: "Enter a folder name." };
    const { driveFetch, DriveUnavailableError } = await import("./driveW9.server");
    try {
      const response = await driveFetch("/files", { fields: "id,name", supportsAllDrives: "true" }, {
        method: "POST",
        contentType: "application/json",
        body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", parents: [data.parentId ?? "root"] }),
      });
      const created = z.object({ id: z.string(), name: z.string() }).parse(await response.json());
      return { ok: true, id: created.id, name: created.name };
    } catch (error) {
      if (error instanceof DriveUnavailableError) return { ok: false, error: UNAVAILABLE };
      return { ok: false, error: error instanceof Error ? error.message : "Could not create the folder." };
    }
  });

export type DriveCopyResult = { ok: true; name: string } | { ok: false; error: string };

export const saveW9CopyToDrive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    path: z.string().min(1).max(300).regex(/^(company|installer|technician)\/[^/]+$/),
    folderId: driveId.optional(),
    fileName: z.string().max(300),
    entityName: z.string().max(200).optional(),
  }).parse(input))
  .handler(async ({ data, context }): Promise<DriveCopyResult> => {
    await requireW9Manager(context.supabase, context.userId);
    if (data.path.includes("..")) return { ok: false, error: "Invalid W9 file." };
    const { data: file, error } = await context.supabase.storage.from("w9-forms").download(data.path);
    if (error || !file || !file.size) return { ok: false, error: "Could not read the saved W9." };
    if (file.size > DRIVE_MAX_BYTES) return { ok: false, error: "This file is larger than 15 MB." };
    const { driveFetch, driveMultipartBody, DriveUnavailableError } = await import("./driveW9.server");
    try {
      const name = driveCopyFileName(data.fileName, data.entityName);
      const mimeType = file.type || "application/octet-stream";
      const boundary = `w9copy${Date.now().toString(36)}`;
      const response = await driveFetch("/files", { uploadType: "multipart", fields: "id,name", supportsAllDrives: "true" }, {
        method: "POST",
        upload: true,
        contentType: `multipart/related; boundary=${boundary}`,
        body: driveMultipartBody({ name, mimeType, parents: [data.folderId ?? "root"] }, await file.arrayBuffer(), mimeType, boundary),
      });
      const saved = z.object({ name: z.string() }).safeParse(await response.json());
      return { ok: true, name: saved.success ? saved.data.name : name };
    } catch (caught) {
      if (caught instanceof DriveUnavailableError) return { ok: false, error: "Google Drive is not connected" };
      return { ok: false, error: caught instanceof Error ? caught.message : "Google Drive did not accept the file." };
    }
  });
