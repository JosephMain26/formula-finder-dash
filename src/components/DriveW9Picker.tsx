import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import { ChevronLeft, FileText, Folder, Image as ImageIcon, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { importW9FromDrive, listDriveW9Files } from "@/lib/driveW9.functions";
import { driveFileProblem, isDriveFolder, type DriveItem } from "@/lib/driveW9";
import type { W9Entity } from "@/lib/w9";

interface DriveW9PickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entity: W9Entity;
  onImported: (path: string, size: number) => void;
}

interface Crumb { id: string; name: string }

function modified(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : format(date, "MMM d, yyyy");
}

export function DriveW9Picker({ open, onOpenChange, entity, onImported }: DriveW9PickerProps) {
  const list = useServerFn(listDriveW9Files);
  const importFile = useServerFn(importW9FromDrive);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [crumbs, setCrumbs] = useState<Crumb[]>([]);
  const [files, setFiles] = useState<DriveItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const request = useRef(0);
  const folderId = crumbs[crumbs.length - 1]?.id;

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (open) return;
    setSearch(""); setQuery(""); setCrumbs([]); setFiles([]); setNextPageToken(null); setMessage(null);
  }, [open]);

  const load = useCallback(async (pageToken: string | null) => {
    const id = ++request.current;
    if (pageToken) setLoadingMore(true); else { setLoading(true); setFiles([]); setNextPageToken(null); }
    setMessage(null);
    try {
      const result = await list({ data: {
        ...(query ? { search: query } : folderId ? { folderId } : {}),
        ...(pageToken ? { pageToken } : {}),
      } });
      if (id !== request.current) return;
      setUnavailable(!result.available);
      setMessage(result.error);
      setFiles(prev => (pageToken ? [...prev, ...result.files] : result.files));
      setNextPageToken(result.nextPageToken);
    } catch (error) {
      if (id !== request.current) return;
      setMessage(error instanceof Error ? error.message : "Could not load Google Drive.");
    } finally {
      if (id === request.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [list, query, folderId]);

  useEffect(() => {
    if (open) void load(null);
  }, [open, load]);

  async function pick(item: DriveItem) {
    if (importingId) return;
    if (isDriveFolder(item.mimeType)) {
      setSearch(""); setQuery("");
      setCrumbs(prev => (query ? [{ id: item.id, name: item.name }] : [...prev, { id: item.id, name: item.name }]));
      return;
    }
    const problem = driveFileProblem(item);
    if (problem) { toast.error(problem); return; }
    setImportingId(item.id);
    try {
      const result = await importFile({ data: { fileId: item.id, entity } });
      if (!result.ok) { toast.error(result.error); return; }
      toast.success(`"${item.name}" added from Google Drive.`);
      onImported(result.path, result.size);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not get the file from Google Drive.");
    } finally {
      setImportingId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={next => { if (!importingId) onOpenChange(next); }}>
      <DialogContent className="flex flex-col gap-3 sm:max-w-xl sm:h-[80vh]">
        <DialogHeader>
          <DialogTitle>Choose a W-9 from Google Drive</DialogTitle>
          <DialogDescription>PDFs and images only, up to 15 MB.</DialogDescription>
        </DialogHeader>

        {unavailable ? (
          <p className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">{message}</p>
        ) : (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search Drive by file name"
                aria-label="Search Google Drive by file name"
                className="h-11 pl-9 text-base"
              />
            </div>

            {!query && (
              <div className="flex min-w-0 items-center gap-1 text-sm">
                {crumbs.length > 0 && (
                  <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Back" onClick={() => setCrumbs(prev => prev.slice(0, -1))} disabled={!!importingId}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                )}
                <div className="flex min-w-0 flex-wrap items-center gap-x-1 text-muted-foreground">
                  <button type="button" className="hover:text-foreground hover:underline" onClick={() => setCrumbs([])} disabled={!!importingId}>My Drive</button>
                  {crumbs.map((crumb, index) => (
                    <span key={crumb.id} className="flex min-w-0 items-center gap-1">
                      <span>/</span>
                      <button
                        type="button"
                        className={index === crumbs.length - 1 ? "max-w-40 truncate font-medium text-foreground" : "max-w-40 truncate hover:text-foreground hover:underline"}
                        onClick={() => setCrumbs(prev => prev.slice(0, index + 1))}
                        disabled={!!importingId}
                      >
                        {crumb.name}
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading Google Drive…
                </div>
              ) : (
                <>
                  {message && <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{message}</p>}
                  {!message && files.length === 0 && (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                      {query ? `No PDFs or images match "${query}".` : "No PDFs, images or folders here."}
                    </p>
                  )}
                  <ul className="divide-y">
                    {files.map(item => {
                      const folder = isDriveFolder(item.mimeType);
                      const Icon = folder ? Folder : item.mimeType === "application/pdf" ? FileText : ImageIcon;
                      const busy = importingId === item.id;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => void pick(item)}
                            disabled={!!importingId}
                            className="grid min-h-12 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-muted disabled:opacity-60"
                          >
                            <Icon className={folder ? "h-5 w-5 shrink-0 text-muted-foreground" : "h-5 w-5 shrink-0 text-primary"} />
                            <span className="min-w-0">
                              <span className="block break-words text-sm font-medium">{item.name}</span>
                              <span className="block text-xs text-muted-foreground">
                                {[folder ? "Folder" : item.mimeType === "application/pdf" ? "PDF" : "Image", modified(item.modifiedTime)].filter(Boolean).join(" · ")}
                              </span>
                            </span>
                            {busy && <span className="flex items-center gap-1 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Adding…</span>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {nextPageToken && (
                    <Button type="button" variant="outline" className="mt-3 min-h-11 w-full" onClick={() => void load(nextPageToken)} disabled={loadingMore || !!importingId}>
                      {loadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {loadingMore ? "Loading…" : "Load more"}
                    </Button>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
