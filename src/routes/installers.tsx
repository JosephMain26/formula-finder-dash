import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, ArrowLeft, Upload } from "lucide-react";
import { toast } from "sonner";
import { W9Field } from "@/components/W9Field";
import { useW9Review, W9ReviewLayout, W9DetailsFields } from "@/components/W9Review";
import { mergeEmptyFields, type W9Parsed } from "@/lib/w9";
import { MobileContactCards, type MobileContactCardItem } from "@/components/MobileContactCards";
import { doubleTap, openRowEditor, DOUBLE_TAP_ROW } from "@/lib/doubleTap";

type Installer = {
  id: string;
  name: string;
  phone_number: string | null;
  email: string | null;
  install_types: string[];
  w9_path: string | null;
  created_at: string;
  updated_at: string;
};

const INSTALL_TYPE_OPTIONS = ["Residential", "Commercial"] as const;

export const Route = createFileRoute("/installers")({
  component: InstallersPage,
  head: () => ({
    meta: [
      { title: "Installers - Jobs Dashboard" },
      { name: "description", content: "Manage installers for door and opener jobs" },
      { property: "og:title", content: "Installers - Jobs Dashboard" },
      { property: "og:description", content: "Manage installers for door and opener jobs" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function InstallersPage() {
  const [installers, setInstallers] = useState<Installer[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchInstallers() {
    setLoading(true);
    const { data } = await (supabase as any).from("installers").select("*").order("name");
    setInstallers((data as Installer[]) || []);
    setLoading(false);
  }

  useEffect(() => { fetchInstallers(); }, []);

  async function deleteInstaller(id: string) {
    if (!confirm("Are you sure you want to delete this installer?")) return;
    await (supabase as any).from("installers").delete().eq("id", id);
    fetchInstallers();
  }

  const mobileItems: MobileContactCardItem[] = installers.map((inst) => ({
    id: inst.id,
    name: inst.name,
    secondary: inst.phone_number || inst.email || "",
    email: inst.email,
    phone: inst.phone_number,
    tags: inst.install_types || [],
    w9Path: inst.w9_path,
    details: [{ label: "Install types", value: inst.install_types?.join(", ") || "—" }],
    edit: <InstallerDialog installer={inst} trigger="edit" onSaved={fetchInstallers} />,
    uploadW9: <InstallerDialog installer={inst} trigger="upload" onSaved={fetchInstallers} />,
    onDelete: () => deleteInstaller(inst.id),
  }));

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-[1200px] mx-auto px-3 sm:px-6 py-3 sm:py-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <Link to="/" className="hidden lg:inline-flex">
              <Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
            </Link>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight truncate">Installers</h1>
              <p className="hidden sm:block text-sm text-muted-foreground mt-0.5">Manage installers for doors and openers</p>
            </div>
          </div>
          <InstallerDialog onSaved={fetchInstallers} />
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-3 sm:px-6 py-4 sm:py-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">All Installers</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-12 text-muted-foreground">Loading...</div>
            ) : installers.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <p className="text-lg font-medium">No installers yet</p>
                <p className="text-sm mt-1">Add your first installer to get started.</p>
              </div>
            ) : (
              <>
              <MobileContactCards items={mobileItems} />
              <div className="hidden lg:block rounded-lg border overflow-x-auto">
                <Table className="min-w-[700px]">
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead>Name</TableHead>
                      <TableHead>Phone Number</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Install Types</TableHead>
                      <TableHead className="w-[100px]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {installers.map((inst) => (
                      <TableRow key={inst.id} {...doubleTap(openRowEditor)} className={DOUBLE_TAP_ROW}>
                        <TableCell className="font-medium">
                          <span>{inst.name}</span>
                          {inst.w9_path && <Badge variant="secondary" className="text-[10px] ml-2">W9 on file</Badge>}
                        </TableCell>
                        <TableCell>{inst.phone_number || "—"}</TableCell>
                        <TableCell>{inst.email || "—"}</TableCell>
                        <TableCell>{inst.install_types?.length ? inst.install_types.join(", ") : "—"}</TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <InstallerDialog installer={inst} onSaved={fetchInstallers} />
                            <Button variant="ghost" size="icon" onClick={() => deleteInstaller(inst.id)}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              </>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

function InstallerDialog({ installer, onSaved, trigger = "icon" }: { installer?: Installer; onSaved: () => void; trigger?: "icon" | "edit" | "upload" }) {
  const isEdit = !!installer;
  const [open, setOpen] = useState(false);
  const w9 = useW9Review("installer", installer?.id, open);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: installer?.name || "",
    phone_number: installer?.phone_number || "",
    email: installer?.email || "",
    install_types: installer?.install_types || [],
    w9_path: installer?.w9_path ?? null,
  });

  function update<K extends keyof typeof form>(field: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function toggleType(type: string, checked: boolean) {
    const next = checked
      ? Array.from(new Set([...(form.install_types || []), type]))
      : (form.install_types || []).filter((t) => t !== type);
    update("install_types", next);
  }

  function applyW9(parsed: W9Parsed) {
    w9.applyParsed(parsed);
    setForm(prev => mergeEmptyFields(prev, { name: parsed.name || parsed.business_name || "", phone_number: parsed.phone || "", email: parsed.email || "" }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (w9.busy || w9.loading || w9.loadError) return;
    if (!form.name.trim()) return;
    setLoading(true);

    const payload = {
      name: form.name.trim(),
      phone_number: form.phone_number || null,
      email: form.email || null,
      install_types: form.install_types,
      w9_path: form.w9_path,
    };

    const recordId = installer?.id || w9.savedId;
    const { data: saved, error } = recordId
      ? await supabase.from("installers").update(payload).eq("id", recordId).select("id").single()
      : await supabase.from("installers").insert(payload).select("id").single();
    if (error || !saved) { setLoading(false); toast.error(error?.message || "Could not save contact."); return; }
    try { await w9.saveDetails(saved.id); }
    catch (error) { setLoading(false); toast.error(error instanceof Error ? error.message : "Could not save W9 details."); return; }
    if (!isEdit) setForm({ name: "", phone_number: "", email: "", install_types: [], w9_path: null });

    setLoading(false);
    setOpen(false);
    onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {isEdit ? trigger === "edit" ? (
          <Button type="button" variant="outline" className="min-h-11 flex-1" data-row-edit><Pencil className="h-4 w-4" /> Edit</Button>
        ) : trigger === "upload" ? (
          <Button type="button" variant="outline" className="min-h-11 flex-1"><Upload className="h-4 w-4" /> Upload W-9</Button>
        ) : (
          <Button variant="ghost" size="icon" data-row-edit><Pencil className="h-4 w-4" /></Button>
        ) : (
          <Button><Plus className="h-4 w-4 mr-2" /> Add Installer</Button>
        )}
      </DialogTrigger>
      <DialogContent className={`w-[calc(100vw-1rem)] max-h-[90vh] overflow-y-auto ${w9.preview ? "sm:max-w-5xl" : "sm:max-w-lg"}`}>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Installer" : "Add Installer"}</DialogTitle>
        </DialogHeader>
        <W9ReviewLayout preview={w9.preview}>
        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          <W9Field entityName={form.name} entity="installer" value={form.w9_path} onChange={next => setForm(prev => ({ ...prev, w9_path: next }))} onParsed={applyW9} onPreview={w9.setPreview} onBusy={w9.setBusy} />
          <div>
            <label className="text-xs font-medium text-muted-foreground">Name *</label>
            <Input value={form.name} onChange={(e) => update("name", e.target.value)} required maxLength={100} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Phone Number</label>
            <Input value={form.phone_number} onChange={(e) => update("phone_number", e.target.value)} maxLength={30} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Email</label>
            <Input type="email" value={form.email} onChange={(e) => update("email", e.target.value)} maxLength={255} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Install Types</label>
            <div className="mt-2 flex flex-col gap-2 rounded-lg border p-3 bg-muted/30">
              {INSTALL_TYPE_OPTIONS.map((type) => {
                const id = `inst-type-${type}`;
                const checked = form.install_types.includes(type);
                return (
                  <div key={type} className="flex items-center gap-3">
                    <Checkbox id={id} checked={checked} onCheckedChange={(v) => toggleType(type, !!v)} />
                    <label htmlFor={id} className="text-sm cursor-pointer">{type}</label>
                  </div>
                );
              })}
            </div>
          </div>

          {w9.canManage && <W9DetailsFields details={w9.details} onChange={w9.setDetails} disabled={w9.loading || w9.loadError} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={loading || w9.busy || w9.loading || w9.loadError}>{loading ? "Saving..." : isEdit ? "Save" : "Add"}</Button>
          </div>
        </form>
        </W9ReviewLayout>
      </DialogContent>
    </Dialog>
  );
}
