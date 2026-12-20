import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2, ArrowLeft, Search, X, Upload } from "lucide-react";
import { MarketerTypeSelect } from "@/components/MarketerTypeSelect";
import { toast } from "sonner";
import { W9Field } from "@/components/W9Field";
import { useW9Review, W9ReviewLayout, W9DetailsFields } from "@/components/W9Review";
import { mergeEmptyFields, type W9Parsed } from "@/lib/w9";
import type { Tables } from "@/integrations/supabase/types";
import { MobileContactCards, type MobileContactCardItem } from "@/components/MobileContactCards";
import { doubleTap, openRowEditor, DOUBLE_TAP_ROW } from "@/lib/doubleTap";
import { summarizeByMarketer } from "@/lib/marketerBalance";
import { loadPartsCharges, type PartsCharge } from "@/lib/partsCharges";

type Company = Tables<"companies">;
type Job = Tables<"jobs">;

export const Route = createFileRoute("/companies")({
  component: CompaniesPage,
  head: () => ({
    meta: [
      { title: "Marketers - Jobs Dashboard" },
      { name: "description", content: "Manage marketers and their revenue percentages" },
      { property: "og:title", content: "Marketers - Jobs Dashboard" },
      { property: "og:description", content: "Manage marketers and their revenue percentages" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function CompaniesPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [allTypes, setAllTypes] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("__all__");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [charges, setCharges] = useState<PartsCharge[]>([]);

  async function fetchCompanies() {
    setLoading(true);
    const [{ data }, { data: jobData }] = await Promise.all([
      supabase.from("companies").select("*").order("company_name"),
      supabase.from("jobs").select("*").order("job_date", { ascending: false }),
    ]);
    setCompanies(data || []);
    setJobs((jobData as Job[]) || []);
    try { setCharges(await loadPartsCharges()); } catch { setCharges([]); }
    setLoading(false);
  }

  async function fetchTypes() {
    const { data } = await (supabase as any).from("marketer_types").select("name").order("name");
    setAllTypes(((data as { name: string }[]) || []).map((t) => t.name));
  }

  useEffect(() => { fetchCompanies(); fetchTypes(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      if (q) {
        const hay = [c.company_name, c.contact_name, c.email].filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (typeFilter !== "__all__") {
        const types = Array.isArray(c.company_type) ? c.company_type : [];
        if (!types.includes(typeFilter)) return false;
      }
      return true;
    });
  }, [companies, search, typeFilter]);

  const mobileItems = useMemo<MobileContactCardItem[]>(() => {
    const balances = new Map(summarizeByMarketer(jobs, undefined, undefined, charges).map((s) => [s.marketer, s.net]));
    return filtered.map((company) => ({
      id: company.id,
      name: company.company_name,
      secondary: company.contact_name || "",
      email: company.email,
      tags: Array.isArray(company.company_type) ? company.company_type : [],
      payLabel: company.percentage != null ? `${company.percentage}%` : "",
      balance: balances.get(company.company_name) ?? 0,
      balanceKind: "marketer",
      w9Path: company.w9_path,
      details: [{ label: "Contact", value: company.contact_name || "—" }],
      edit: <CompanyDialog company={company} trigger="edit" onSaved={() => { fetchCompanies(); fetchTypes(); }} />,
      uploadW9: <CompanyDialog company={company} trigger="upload" onSaved={() => { fetchCompanies(); fetchTypes(); }} />,
      onDelete: () => deleteCompany(company.id),
    }));
  }, [filtered, jobs, charges]);

  async function deleteCompany(id: string) {
    if (!confirm("Are you sure you want to delete this company?")) return;
    await supabase.from("companies").delete().eq("id", id);
    fetchCompanies();
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-[1200px] mx-auto px-3 sm:px-6 py-3 sm:py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <Link to="/" className="hidden lg:inline-flex">
              <Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
            </Link>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight truncate">Marketers</h1>
              <p className="hidden sm:block text-sm text-muted-foreground mt-0.5">Manage marketers and revenue percentages</p>
            </div>
          </div>
          <div className="flex justify-end sm:justify-start">
            <CompanyDialog onSaved={() => { fetchCompanies(); fetchTypes(); }} />
          </div>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-3 sm:px-6 py-4 sm:py-6">
        <Card>
          <CardHeader className="gap-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-lg">All Marketers</CardTitle>
              <span className="text-xs text-muted-foreground">
                {filtered.length} of {companies.length}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, contact, or email..."
                  className="pl-8 h-9"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="h-9 w-full sm:w-[200px]">
                  <SelectValue placeholder="Filter by type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All types</SelectItem>
                  {allTypes.map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-12 text-muted-foreground">Loading...</div>
            ) : companies.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <p className="text-lg font-medium">No marketers yet</p>
                <p className="text-sm mt-1">Add your first marketer to get started.</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <p className="text-sm">No marketers match your filters.</p>
              </div>
            ) : (
              <>
              <MobileContactCards items={mobileItems} />
              <div className="hidden lg:block rounded-lg border overflow-x-auto">
                <Table className="min-w-[700px]">
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead>Marketer Name</TableHead>
                      <TableHead>Contact</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead className="text-right">Percentage</TableHead>
                      <TableHead className="w-[100px]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((company) => (
                      <TableRow key={company.id} {...doubleTap(openRowEditor)} className={DOUBLE_TAP_ROW}>
                        <TableCell className="font-medium">
                          <span>{company.company_name}</span>
                          {company.w9_path && <Badge variant="secondary" className="text-[10px] ml-2">W9 on file</Badge>}
                        </TableCell>
                        <TableCell>{company.contact_name || "—"}</TableCell>
                        <TableCell>{company.email || "—"}</TableCell>
                        <TableCell>
                          {Array.isArray(company.company_type) && company.company_type.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {company.company_type.map((t) => (
                                <Badge key={t} variant="secondary" className="text-xs">{t}</Badge>
                              ))}
                            </div>
                          ) : "—"}
                        </TableCell>
                        <TableCell className="text-right font-medium text-primary">
                          {company.percentage != null ? `${company.percentage}%` : "—"}
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <CompanyDialog company={company} onSaved={() => { fetchCompanies(); fetchTypes(); }} />
                            <Button variant="ghost" size="icon" onClick={() => deleteCompany(company.id)}>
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

function CompanyDialog({ company, onSaved, trigger = "icon" }: { company?: Company; onSaved: () => void; trigger?: "icon" | "edit" | "upload" }) {
  const isEdit = !!company;
  const [open, setOpen] = useState(false);
  const w9 = useW9Review("company", company?.id, open);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState<{
    company_name: string;
    contact_name: string;
    email: string;
    company_type: string[];
    percentage: string;
    w9_path: string | null;
  }>({
    company_name: company?.company_name || "",
    contact_name: company?.contact_name || "",
    email: company?.email || "",
    company_type: Array.isArray(company?.company_type) ? company?.company_type || [] : [],
    percentage: company?.percentage?.toString() || "50",
    w9_path: company?.w9_path ?? null,
  });

  function update(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function applyW9(parsed: W9Parsed) {
    w9.applyParsed(parsed);
    setForm(prev => mergeEmptyFields(prev, { company_name: parsed.business_name || parsed.name || "", contact_name: parsed.name || "", email: parsed.email || "" }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (w9.busy || w9.loading || w9.loadError) return;
    if (!form.company_name.trim()) return;
    setLoading(true);

    const payload = {
      company_name: form.company_name,
      contact_name: form.contact_name || null,
      email: form.email || null,
      company_type: form.company_type,
      percentage: form.percentage ? parseFloat(form.percentage) : 50,
      w9_path: form.w9_path,
    };

    const recordId = company?.id || w9.savedId;
    const { data: saved, error } = recordId
      ? await supabase.from("companies").update(payload).eq("id", recordId).select("id").single()
      : await supabase.from("companies").insert(payload).select("id").single();
    if (error || !saved) { setLoading(false); toast.error(error?.message || "Could not save contact."); return; }
    try { await w9.saveDetails(saved.id); }
    catch (error) { setLoading(false); toast.error(error instanceof Error ? error.message : "Could not save W9 details."); return; }
    if (!isEdit) setForm({ company_name: "", contact_name: "", email: "", company_type: [], percentage: "50", w9_path: null });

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
          <Button><Plus className="h-4 w-4 mr-2" /> Add Marketer</Button>
        )}
      </DialogTrigger>
      <DialogContent className={`w-[calc(100vw-1rem)] max-h-[90vh] overflow-y-auto ${w9.preview ? "sm:max-w-5xl" : "sm:max-w-lg"}`}>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Marketer" : "Add Marketer"}</DialogTitle>
        </DialogHeader>
        <W9ReviewLayout preview={w9.preview}>
        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          <W9Field entityName={form.company_name} entity="company" value={form.w9_path} onChange={next => setForm(prev => ({ ...prev, w9_path: next }))} onParsed={applyW9} onPreview={w9.setPreview} onBusy={w9.setBusy} />
          <div>
            <label className="text-xs font-medium text-muted-foreground">Marketer Name *</label>
            <Input value={form.company_name} onChange={(e) => update("company_name", e.target.value)} required />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Contact Name</label>
            <Input value={form.contact_name} onChange={(e) => update("contact_name", e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Email</label>
            <Input type="email" value={form.email} onChange={(e) => update("email", e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Type</label>
            <MarketerTypeSelect
              value={form.company_type}
              onChange={(next) => setForm((prev) => ({ ...prev, company_type: next }))}
            />
            <p className="text-xs text-muted-foreground mt-1">Select one or more types. Create new tags inline.</p>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Marketer Percentage (%)</label>
            <Input type="number" step="0.01" min="0" max="100" value={form.percentage} onChange={(e) => update("percentage", e.target.value)} />
            <p className="text-xs text-muted-foreground mt-1">Marketer's share of job revenue</p>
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
