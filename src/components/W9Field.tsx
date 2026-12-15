import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { compressImage } from "@/lib/compressImage";
import { Button } from "@/components/ui/button";
import { ExternalLink, FileText, HardDrive, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { parseW9 } from "@/lib/w9Ai.functions";
import type { W9Parsed } from "@/lib/w9";
import { DriveW9Picker } from "@/components/DriveW9Picker";
import { DRIVE_ROOT_FOLDER, W9_READ_MAX_BYTES, type DriveFolderRef } from "@/lib/driveW9";
import { saveW9CopyToDrive } from "@/lib/driveW9.functions";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const DRIVE_FOLDER_KEY = "w9-drive-folder";
function lastDriveFolder(): DriveFolderRef {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(DRIVE_FOLDER_KEY) || "null");
    if (saved && typeof saved === "object" && "name" in saved && typeof saved.name === "string" && "id" in saved && (saved.id === null || typeof saved.id === "string")) {
      return { id: saved.id, name: saved.name };
    }
  } catch { /* unreadable storage: fall back to My Drive */ }
  return DRIVE_ROOT_FOLDER;
}

const BUCKET = "w9-forms";
const MAX_PDF_BYTES = 10 * 1024 * 1024;

interface W9FieldProps {
  entity: "company" | "installer" | "technician";
  /** Marketer / technician / installer name, used to name the copy saved to Google Drive. */
  entityName?: string;
  value: string | null;
  onChange: (path: string | null) => void;
  onParsed: (data: W9Parsed) => void;
  onPreview: (url: string) => void;
  onBusy: (busy: boolean) => void;
}

function displayName(path: string): string {
  const file = path.split("/").pop() || path;
  return file.replace(/^\d+-/, "");
}

export function W9Field({ entity, entityName, value, onChange, onParsed, onPreview, onBusy }: W9FieldProps) {
  const { isAdmin, isManager } = useAuth();
  const canManage = isAdmin || isManager;
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [opening, setOpening] = useState(false);
  const [reading, setReading] = useState(false);
  const [driveOpen, setDriveOpen] = useState(false);
  // "Save a copy to Google Drive?" step shown after a manual upload.
  const [copy, setCopy] = useState<{ path: string; fileName: string } | null>(null);
  const [copyFolder, setCopyFolder] = useState<DriveFolderRef>(DRIVE_ROOT_FOLDER);
  const [folderOpen, setFolderOpen] = useState(false);
  const [copying, setCopying] = useState(false);
  const saveCopy = useServerFn(saveW9CopyToDrive);

  async function saveCopyTo(folder: DriveFolderRef) {
    if (!copy || copying) return;
    setCopying(true);
    try {
      const owner = (entityName ?? "").trim();
      const result = await saveCopy({ data: {
        path: copy.path, fileName: copy.fileName,
        ...(folder.id ? { folderId: folder.id } : {}),
        ...(owner ? { entityName: owner } : {}),
      } });
      if (!result.ok) {
        toast.error(`Google Drive copy failed: ${result.error} The W9 is still saved here.`);
        return;
      }
      try { localStorage.setItem(DRIVE_FOLDER_KEY, JSON.stringify(folder)); } catch { /* remembering the folder is optional */ }
      setCopyFolder(folder);
      toast.success(`Copy saved to Google Drive / ${folder.name}`);
      setFolderOpen(false);
      setCopy(null);
    } catch {
      toast.error("Google Drive copy failed. The W9 is still saved here.");
    } finally {
      setCopying(false);
    }
  }
  const parse = useServerFn(parseW9);
  const callbacks = useRef({ onParsed, onPreview, onBusy });
  callbacks.current = { onParsed, onPreview, onBusy };
  useEffect(() => {
    callbacks.current.onBusy(uploading || reading);
  }, [uploading, reading]);
  useEffect(() => {
    let active = true;
    if (!value || !canManage) { callbacks.current.onPreview(""); return; }
    supabase.storage.from(BUCKET).createSignedUrl(value, 3600).then(({ data, error }) => {
      if (active) {
        callbacks.current.onPreview(data?.signedUrl || "");
        if (error) toast.error("Could not preview the W9. Use View or try again.");
      }
    });
    return () => { active = false; };
  }, [value, canManage]);
  async function readW9(path: string) {
    setReading(true);
    try {
      const parsed = await parse({ data: { path } });
      callbacks.current.onParsed(parsed);
      const found = Object.entries(parsed).filter(([, v]) => !!v).map(([key]) => ({ name: "Name", business_name: "Business name", address: "Address", city: "City", state: "State", zip: "ZIP", email: "Email", phone: "Phone", tax_id_type: "Tax ID type", tax_id: "SSN / EIN" })[key as keyof W9Parsed]);
      toast.success(found.length ? `W9 read: ${found.join(", ")}. Empty fields filled; review before saving.` : "No completed fields found. Enter the details manually.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not read W9. Enter details manually."); }
    finally { setReading(false); }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.files?.[0];
    e.target.value = "";
    if (!raw) return;

    const isPdf = raw.type === "application/pdf";
    const isImg = raw.type.startsWith("image/");
    if (!isPdf && !isImg) {
      toast.error("Please upload a PDF or image file.");
      return;
    }
    if (isPdf && raw.size > MAX_PDF_BYTES) {
      toast.error("PDF must be 10 MB or smaller.");
      return;
    }

    setUploading(true);
    try {
      const file = isImg ? await compressImage(raw, 180) : raw;
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "w9";
      const path = `${entity}/${Date.now()}-${safe}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
        contentType: file.type || undefined,
        upsert: false,
      });
      if (error) {
        toast.error(error.message || "Failed to upload W9.");
        return;
      }
      onChange(path);
      setCopyFolder(lastDriveFolder());
      setCopy({ path, fileName: file.name || raw.name });
      await readW9(path);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not upload W9.");
    } finally {
      setUploading(false);
    }
  }

  // A file picked from Google Drive is already stored by the server; from here it is treated like a manual upload.
  async function handleDriveFile(path: string, size: number) {
    onChange(path);
    if (size > W9_READ_MAX_BYTES) {
      toast.info("W9 saved. It is over 10 MB, so it was not read automatically; enter the details manually.");
      return;
    }
    await readW9(path);
  }

  async function handleView() {
    if (!value) return;
    setOpening(true);
    try {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(value, 300);
      if (error || !data?.signedUrl) {
        toast.error(error?.message || "Could not open W9.");
        return;
      }
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } finally {
      setOpening(false);
    }
  }

  if (!canManage) {
    return (
      <div>
        <label className="text-xs font-medium text-muted-foreground">W9 Form</label>
        <p className="text-xs text-muted-foreground mt-1">
          {value ? "W9 on file (admins and managers only)" : "No W9 uploaded (admins and managers only)"}
        </p>
      </div>
    );
  }

  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground">W9 Form (optional)</label>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/*"
        className="hidden"
        onChange={handleFile}
      />
      {value ? (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-4 w-4 shrink-0 text-primary" />
            <span className="text-sm truncate" title={displayName(value)}>
              {displayName(value)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="button" variant="outline" size="sm" onClick={() => readW9(value)} disabled={uploading || reading}>
              {reading && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />}{reading ? "Reading W9..." : "Re-read W9"}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={handleView} disabled={opening}>
              {opening ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <ExternalLink className="h-3.5 w-3.5 mr-1" />}
              View
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={uploading || reading}>
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <Upload className="h-3.5 w-3.5 mr-1" />}
              Replace
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setDriveOpen(true)} disabled={uploading || reading}>
              <HardDrive className="h-3.5 w-3.5 mr-1" />
              From Google Drive
            </Button>
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={uploading || reading} onClick={() => onChange(null)} title="Remove W9">
              <Trash2 className="h-3.5 w-3.5 text-destructive" />
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={uploading || reading}>
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Upload className="h-3.5 w-3.5 mr-1.5" />}
            {uploading ? "Uploading..." : "Upload W9 (PDF or photo)"}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setDriveOpen(true)} disabled={uploading || reading}>
            <HardDrive className="h-3.5 w-3.5 mr-1" />
            From Google Drive
          </Button>
        </div>
      )}
      <DriveW9Picker open={driveOpen} onOpenChange={setDriveOpen} entity={entity} onImported={handleDriveFile} />
      <Dialog open={!!copy && !folderOpen} onOpenChange={next => { if (!next && !copying) setCopy(null); }}>
        <DialogContent compact className="max-w-md">
          <DialogHeader>
            <DialogTitle>Save a copy to Google Drive?</DialogTitle>
            <DialogDescription>
              The W9 is saved here. A copy can also go to <span className="font-medium text-foreground">Google Drive / {copyFolder.name}</span>.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:space-x-0">
            <Button type="button" variant="ghost" className="min-h-11" onClick={() => setCopy(null)} disabled={copying}>Skip</Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setFolderOpen(true)} disabled={copying}>Choose folder</Button>
            <Button type="button" className="min-h-11" onClick={() => void saveCopyTo(copyFolder)} disabled={copying}>
              {copying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save here
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <DriveW9Picker open={folderOpen} onOpenChange={setFolderOpen} entity={entity} folderMode={{ onChoose: folder => void saveCopyTo(folder), busy: copying }} />
    </div>
  );
}