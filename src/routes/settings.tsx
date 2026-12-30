import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Plus, Trash2, Building2, Wrench, Brain, Users, User, FormInput, MessageSquare, HelpCircle, Download, FileText, Zap, CreditCard, LayoutTemplate, Package, Store, Shapes, Receipt, Wallet, Phone, Bell } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { JobFormBuilder } from "@/components/settings/JobFormBuilder";
import { MessageTemplatesManager } from "@/components/settings/MessageTemplatesManager";
import { BillingTemplatesManager } from "@/components/settings/BillingTemplatesManager";
import { EmailTemplatesManager } from "@/components/settings/EmailTemplatesManager";
import { StatusesManager } from "@/components/settings/StatusesManager";
import { TypeGroupsManager } from "@/components/settings/TypeGroupsManager";
import { InstallationCatalogManager } from "@/components/settings/InstallationCatalogManager";
import { DoorCentersManager } from "@/components/settings/DoorCentersManager";
import { PaymentDefaultsManager } from "@/components/settings/PaymentDefaultsManager";
import { PhoneNumberSetup } from "@/components/settings/PhoneNumberSetup";
import { RemoteLinkButton } from "@/components/RemoteLinkButton";
import { UsersManager } from "@/components/UsersManager";
import { AIRuleBuilder } from "@/components/settings/AIRuleBuilder";
import { AutomationCenter } from "@/components/settings/AutomationCenter";
import { MyProfileCard } from "@/components/MyProfileCard";
import { AppearanceCard } from "@/components/theme/ThemeControls";
import { DeleteAccountCard } from "@/components/DeleteAccountCard";
import { NotificationsSettings } from "@/components/settings/NotificationsSettings";
import { SecuritySettings } from "@/components/settings/SecuritySettings";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import {
  loadPaymentMethods,
  savePaymentMethods,
  newPaymentMethod,
  loadTemplates,
  saveTemplates,
  type PaymentMethod,
  type TemplatesSetting,
} from "@/lib/settings";
import {
  loadAITraining,
  saveAITraining,
  newMarketerRule,
  emptyTraining,
  type AITrainingSetting,
} from "@/lib/aiTraining";
import { toast } from "sonner";

export const Route = createFileRoute("/settings")({
  validateSearch: (s: Record<string, unknown>): { tab?: string } => ({
    tab: typeof s["tab"] === "string" ? s["tab"] : undefined,
  }),
  component: SettingsPage,
  head: () => ({
    meta: [
      { title: "Settings - Jobz Track" },
      { name: "description", content: "Configure payment methods, templates, and AI training" },
      { property: "og:title", content: "Settings - Jobz Track" },
      { property: "og:description", content: "Configure payment methods, templates, and AI training" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const SETTINGS_NAV = [
  {
    label: "Account",
    items: [
      { value: "profile", label: "My Profile", icon: User },
      { value: "notifications", label: "Notifications", icon: Bell },
      { value: "users", label: "Users", icon: Users },
    ],
  },
  {
    label: "Jobs",
    items: [
      { value: "form", label: "Job Form & Statuses", icon: FormInput },
      { value: "types", label: "Job & Comp Types", icon: Shapes },
      { value: "payment", label: "Payment Methods", icon: CreditCard },
      { value: "payment-defaults", label: "Payment Collection", icon: Wallet },
    ],
  },
  {
    label: "Messaging",
    items: [
      { value: "phone", label: "Phone number", icon: Phone },
    ],
  },
  {
    label: "Content",
    items: [
      { value: "templates", label: "Templates", icon: LayoutTemplate },
      { value: "messages", label: "Message Templates", icon: MessageSquare },
      { value: "billing-templates", label: "Estimate & Invoice Templates", icon: Receipt },
      { value: "catalog", label: "Installation Catalog", icon: Package },
      { value: "doors", label: "Door Centers", icon: Store },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { value: "ai", label: "AI Rules", icon: Brain },
      { value: "automations", label: "Automations", icon: Zap },
    ],
  },
  {
    label: "Support",
    items: [{ value: "help", label: "Help", icon: HelpCircle }],
  },
] as const;

function SettingsPage() {
  const { isAdmin, loading } = useAuth();
  if (loading) return <div className="min-h-screen bg-background" />;
  // Everyone may open Settings, but only admins get the full page. For everyone else nothing but
  // Notifications is rendered, so no other section mounts or loads its data.
  return isAdmin ? <AdminSettings /> : <NotificationsOnlySettings />;
}

function NotificationsOnlySettings() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-3xl mx-auto px-3 sm:px-6 py-3 sm:py-5">
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight truncate">Settings</h1>
          <p className="hidden sm:block text-sm text-muted-foreground mt-0.5">Notifications</p>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
        <NotificationsSettings />
        <div className="mt-4"><SecuritySettings /></div>
      </main>
    </div>
  );
}

function AdminSettings() {
  const { tab: queryTab } = Route.useSearch();
  const [tab, setTab] = useState<string>(queryTab ?? "profile");
  useEffect(() => { if (queryTab) setTab(queryTab); }, [queryTab]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);

  const [templates, setTemplates] = useState<TemplatesSetting>({ dashboardViews: [], exportTemplates: [] });
  const [training, setTraining] = useState<AITrainingSetting>(emptyTraining);
  const [companyNames, setCompanyNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [m, t, ai, c] = await Promise.all([
        loadPaymentMethods(),
        loadTemplates(),
        loadAITraining(),
        supabase.from("companies").select("company_name").order("company_name"),
      ]);
      setMethods(m);
      setTemplates(t);
      setTraining(ai);
      setCompanyNames(((c.data as { company_name: string }[]) || []).map((r) => r.company_name).filter(Boolean));
      setLoading(false);
    })();
  }, []);

  function flash(msg: string) {
    setSavedAt(msg);
    setTimeout(() => setSavedAt(null), 1800);
  }

  // ----- Payment methods -----
  function updateMethod(id: string, patch: Partial<PaymentMethod>) {
    setMethods((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }
  function addMethod() { setMethods((prev) => [...prev, newPaymentMethod("")]); }
  function removeMethod(id: string) { setMethods((prev) => prev.filter((m) => m.id !== id)); }
  async function savePayments() {
    const cleaned = methods.map((m) => ({ ...m, name: m.name.trim() })).filter((m) => m.name.length > 0);
    setMethods(cleaned);
    await savePaymentMethods(cleaned);
    flash("Payment methods saved ✓");
  }

  // ----- Templates -----
  async function deleteDashboardView(id: string) {
    const next = { ...templates, dashboardViews: templates.dashboardViews.filter((v) => v.id !== id) };
    setTemplates(next); await saveTemplates(next); flash("Template deleted ✓");
  }
  async function deleteExportTemplate(id: string) {
    const next = { ...templates, exportTemplates: templates.exportTemplates.filter((v) => v.id !== id) };
    setTemplates(next); await saveTemplates(next); flash("Template deleted ✓");
  }
  async function renameDashboardView(id: string, name: string) {
    const next = { ...templates, dashboardViews: templates.dashboardViews.map((v) => (v.id === id ? { ...v, name } : v)) };
    setTemplates(next); await saveTemplates(next);
  }
  async function renameExportTemplate(id: string, name: string) {
    const next = { ...templates, exportTemplates: templates.exportTemplates.map((v) => (v.id === id ? { ...v, name } : v)) };
    setTemplates(next); await saveTemplates(next);
  }

  // ----- AI Training -----
  function addRule() { setTraining((p) => ({ ...p, marketerRules: [...p.marketerRules, newMarketerRule()] })); }
  function updateRule(id: string, patch: Partial<{ marketerName: string; patternsText: string }>) {
    setTraining((p) => ({
      ...p,
      marketerRules: p.marketerRules.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r };
        if (patch.marketerName !== undefined) next.marketerName = patch.marketerName;
        if (patch.patternsText !== undefined) {
          next.patterns = patch.patternsText.split(",").map((s) => s.trim()).filter(Boolean);
        }
        return next;
      }),
    }));
  }
  function removeRule(id: string) {
    setTraining((p) => ({ ...p, marketerRules: p.marketerRules.filter((r) => r.id !== id) }));
  }
  function clearCorrections() {
    setTraining((p) => ({ ...p, corrections: [] }));
  }
  async function saveTraining() {
    const cleaned: AITrainingSetting = {
      ...training,
      marketerRules: training.marketerRules
        .map((r) => ({ ...r, marketerName: r.marketerName.trim() }))
        .filter((r) => r.marketerName && r.patterns.length > 0),
    };
    setTraining(cleaned);
    await saveAITraining(cleaned);
    toast.success("AI training saved");
    flash("AI training saved ✓");
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-[1400px] mx-auto px-3 sm:px-6 py-3 sm:py-5 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link to="/" className="hidden lg:inline-flex">
              <Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
            </Link>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight truncate">Settings</h1>
              <p className="hidden sm:block text-sm text-muted-foreground mt-0.5">Configure application preferences</p>
            </div>
          </div>
          <div className="hidden md:flex items-center gap-2 flex-wrap justify-end">
            {savedAt && <span className="text-sm text-muted-foreground mr-2">{savedAt}</span>}
            <Link to="/companies">
              <Button variant="outline" size="sm"><Building2 className="h-4 w-4 mr-2" /> Marketers</Button>
            </Link>
            <Link to="/technicians">
              <Button variant="outline" size="sm"><Wrench className="h-4 w-4 mr-2" /> Technicians</Button>
            </Link>
            <Link to="/installers">
              <Button variant="outline" size="sm"><Wrench className="h-4 w-4 mr-2" /> Installers</Button>
            </Link>
            <Link to="/clients">
              <Button variant="outline" size="sm"><Users className="h-4 w-4 mr-2" /> Clients</Button>
            </Link>
            <RemoteLinkButton />
          </div>
          <div className="md:hidden">
            <RemoteLinkButton />
          </div>
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto px-3 sm:px-6 py-4 sm:py-6">
        <Tabs value={tab} onValueChange={setTab} className="flex flex-col lg:flex-row lg:items-start gap-4 lg:gap-8">
          {/* Mobile: compact picker */}
          <div className="lg:hidden">
            <Select value={tab} onValueChange={setTab}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {SETTINGS_NAV.map((group) => (
                  <SelectGroup key={group.label}>
                    <SelectLabel>{group.label}</SelectLabel>
                    {group.items.map((i) => (
                      <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Desktop: grouped sidebar */}
          <aside className="hidden lg:block w-56 shrink-0 sticky top-20 space-y-5">
            {SETTINGS_NAV.map((group) => (
              <div key={group.label} className="space-y-1">
                <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </p>
                <TabsList className="flex-col h-auto w-full bg-transparent p-0 gap-0.5 items-stretch">
                  {group.items.map((i) => (
                    <TabsTrigger
                      key={i.value}
                      value={i.value}
                      className="justify-start w-full px-2 py-1.5 text-sm data-[state=active]:bg-muted data-[state=active]:text-foreground data-[state=active]:shadow-none"
                    >
                      <i.icon className="h-4 w-4 mr-2 shrink-0" />
                      <span className="truncate">{i.label}</span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
            ))}
          </aside>

          <div className="flex-1 min-w-0 [&>[role=tabpanel]]:mt-0">


          {/* MY PROFILE */}
          <TabsContent value="profile" className="mt-4">
            <MyProfileCard />
            <div className="mt-4 space-y-3">
              <AppearanceCard />
              <SecuritySettings />
              <DeleteAccountCard />
              <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                <Link to="/privacy" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground">Privacy Policy</Link>
                <Link to="/terms" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground">Terms of Use</Link>
                <Link to="/support" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground">Support</Link>
              </p>
            </div>
          </TabsContent>

          <TabsContent value="notifications" className="mt-4">
            <NotificationsSettings />
          </TabsContent>

          {/* JOB FORM & STATUSES */}
          <TabsContent value="form" className="mt-4 space-y-6">
            <StatusesManager />
            <JobFormBuilder />
          </TabsContent>

          <TabsContent value="types" className="mt-4">
            <TypeGroupsManager />
          </TabsContent>

          <TabsContent value="payment-defaults" className="mt-4">
            <PaymentDefaultsManager />
          </TabsContent>

          <TabsContent value="phone" className="mt-4">
            <PhoneNumberSetup />
          </TabsContent>

          <TabsContent value="payment" className="mt-4">
            <Card>
              <CardHeader><CardTitle>Payment Methods</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {loading ? (
                  <p className="text-sm text-muted-foreground">Loading…</p>
                ) : (
                  <>
                    <div className="space-y-2">
                      {methods.length === 0 && (
                        <p className="text-sm text-muted-foreground">No payment methods yet — add your first one below.</p>
                      )}
                      {methods.map((m) => (
                        <div key={m.id} className="flex items-center gap-2 border rounded-md p-2">
                          <Input
                            placeholder="Method name (e.g. Zelle)"
                            value={m.name}
                            onChange={(e) => updateMethod(m.id, { name: e.target.value })}
                            className="flex-1 h-9"
                          />
                          <div className="flex items-center gap-1">
                            <span className="text-xs text-muted-foreground">Fee %</span>
                            <Input
                              type="number" step="0.01" min="0" max="100" placeholder="0"
                              value={m.feePercent ?? ""}
                              onChange={(e) =>
                                updateMethod(m.id, { feePercent: e.target.value === "" ? undefined : parseFloat(e.target.value) })
                              }
                              className="w-20 h-9"
                            />
                          </div>
                          <Button variant="ghost" size="icon" onClick={() => removeMethod(m.id)} className="h-9 w-9">
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-3 pt-2">
                      <Button variant="outline" size="sm" onClick={addMethod}>
                        <Plus className="h-4 w-4 mr-2" /> Add method
                      </Button>
                      <Button onClick={savePayments}>Save Changes</Button>
                    </div>
                    <p className="text-xs text-muted-foreground pt-1">
                      Set a Fee % for any method (e.g. Credit Card 3%) — it will auto-fill the CC Fee field when that method is selected on a job.
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* TEMPLATES */}
          <TabsContent value="templates" className="mt-4 space-y-6">
            <Card>
              <CardHeader><CardTitle>Dashboard View Templates</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {loading ? (
                  <p className="text-sm text-muted-foreground">Loading…</p>
                ) : templates.dashboardViews.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No saved views. Open the dashboard, choose your columns, then click <em>Save view as template</em>.
                  </p>
                ) : (
                  templates.dashboardViews.map((v) => (
                    <div key={v.id} className="flex items-center gap-2 border rounded-md p-2">
                      <Input
                        value={v.name}
                        onChange={(e) =>
                          setTemplates((prev) => ({
                            ...prev,
                            dashboardViews: prev.dashboardViews.map((d) => (d.id === v.id ? { ...d, name: e.target.value } : d)),
                          }))
                        }
                        onBlur={(e) => renameDashboardView(v.id, e.target.value)}
                        className="flex-1 h-9"
                      />
                      <span className="text-xs text-muted-foreground">{v.visibleColumns.length} columns</span>
                      <Button variant="ghost" size="icon" onClick={() => deleteDashboardView(v.id)} className="h-9 w-9">
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>PDF Export Templates</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {loading ? (
                  <p className="text-sm text-muted-foreground">Loading…</p>
                ) : templates.exportTemplates.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No saved export templates. Open <em>Export PDF</em>, configure fields/sections, then save it as a template.
                  </p>
                ) : (
                  templates.exportTemplates.map((t) => (
                    <div key={t.id} className="flex items-center gap-2 border rounded-md p-2">
                      <Input
                        value={t.name}
                        onChange={(e) =>
                          setTemplates((prev) => ({
                            ...prev,
                            exportTemplates: prev.exportTemplates.map((d) => (d.id === t.id ? { ...d, name: e.target.value } : d)),
                          }))
                        }
                        onBlur={(e) => renameExportTemplate(t.id, e.target.value)}
                        className="flex-1 h-9"
                      />
                      <span className="text-xs text-muted-foreground">
                        {t.columns.length} fields · {t.sections.filter((s) => s.enabled).length} sections
                      </span>
                      <Button variant="ghost" size="icon" onClick={() => deleteExportTemplate(t.id)} className="h-9 w-9">
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* MESSAGE TEMPLATES */}
          <TabsContent value="messages" className="mt-4">
            <MessageTemplatesManager />
          </TabsContent>

          <TabsContent value="billing-templates" className="mt-4">
            <div className="space-y-4">
              <BillingTemplatesManager />
              <EmailTemplatesManager />
            </div>
          </TabsContent>

          <TabsContent value="catalog" className="mt-4">
            <InstallationCatalogManager />
          </TabsContent>

          <TabsContent value="doors" className="mt-4">
            <DoorCentersManager />
          </TabsContent>


          {/* AUTOMATIONS */}
          <TabsContent value="automations" className="mt-4">
            <AutomationCenter />
          </TabsContent>

          {/* AI TRAINING */}
          <TabsContent value="ai" className="mt-4 space-y-6">
            <AIRuleBuilder />
            <Card>
              <CardHeader>
                <CardTitle>Marketer Mapping Rules</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  When a parsed message mentions any of the listed names/keywords (case-insensitive),
                  the marketer will be set automatically. Separate keywords with commas.
                </p>
                {training.marketerRules.length === 0 && (
                  <p className="text-sm text-muted-foreground">No rules yet — add your first one below.</p>
                )}
                {training.marketerRules.map((r) => (
                  <div key={r.id} className="flex flex-col sm:grid sm:grid-cols-12 gap-2 sm:items-center border rounded-md p-2">
                    <div className="sm:col-span-4">
                      <Select
                        value={r.marketerName || ""}
                        onValueChange={(v) => updateRule(r.id, { marketerName: v })}
                        disabled={companyNames.length === 0}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder={companyNames.length === 0 ? "No marketers — add some first" : "Select marketer"} />
                        </SelectTrigger>
                        <SelectContent>
                          {companyNames.map((name) => (
                            <SelectItem key={name} value={name}>{name}</SelectItem>
                          ))}
                          {r.marketerName && !companyNames.includes(r.marketerName) && (
                            <SelectItem value={r.marketerName}>{r.marketerName} (missing)</SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                    <Input
                      className="sm:col-span-7 h-9"
                      placeholder="Keywords / company names that map to this marketer (comma separated)"
                      value={r.patterns.join(", ")}
                      onChange={(e) => updateRule(r.id, { patternsText: e.target.value })}
                    />
                    <Button variant="ghost" size="icon" onClick={() => removeRule(r.id)} className="h-9 w-9 sm:col-span-1 self-end sm:self-auto">
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                ))}
                <div className="flex gap-2 pt-1">
                  <Button variant="outline" size="sm" onClick={addRule}>
                    <Plus className="h-4 w-4 mr-2" /> Add rule
                  </Button>
                  <Button size="sm" onClick={saveTraining}>Save</Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>General AI Rules / Memory</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Free-form instructions the AI will always follow when parsing messages
                  (e.g. "If the message contains 'urgent', set notes to start with URGENT", or
                  "Phone numbers without + are US numbers").
                </p>
                <Textarea
                  rows={6}
                  value={training.generalRules}
                  onChange={(e) => setTraining((p) => ({ ...p, generalRules: e.target.value }))}
                  placeholder="Write any rules the AI should remember..."
                />
                <div className="flex justify-end">
                  <Button size="sm" onClick={saveTraining}>Save</Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recent Corrections (auto-learned)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  Every time you fix a parsed value before submitting, it's recorded here and sent
                  to the AI as additional context next time.
                </p>
                {training.corrections.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No corrections recorded yet.</p>
                ) : (
                  <div className="border rounded-md divide-y max-h-80 overflow-auto">
                    {training.corrections.map((c) => (
                      <div key={c.id} className="p-2 text-xs flex items-center gap-2">
                        <span className="text-muted-foreground w-32 shrink-0">
                          {new Date(c.at).toLocaleString()}
                        </span>
                        <span className="font-medium w-20 shrink-0">{c.field}</span>
                        <span className="line-through text-muted-foreground truncate">{c.parsed || "—"}</span>
                        <span>→</span>
                        <span className="font-semibold truncate">{c.corrected}</span>
                      </div>
                    ))}
                  </div>
                )}
                {training.corrections.length > 0 && (
                  <div className="flex justify-end pt-1">
                    <Button variant="outline" size="sm" onClick={async () => { clearCorrections(); await saveAITraining({ ...training, corrections: [] }); toast.success("Cleared"); }}>
                      Clear history
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* USERS */}
          <TabsContent value="users" className="mt-4">
            <UsersManager />
          </TabsContent>

          {/* HELP */}
          <TabsContent value="help" className="mt-4">
            <Card>
              <CardHeader><CardTitle>Documentation</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-start gap-3">
                  <FileText className="h-5 w-5 mt-0.5 text-muted-foreground shrink-0" />
                  <div>
                    <p className="text-sm font-medium">Application Reference Handbook</p>
                    <p className="text-sm text-muted-foreground">
                      A complete PDF reference covering every page, field, button, setting, and
                      calculation formula used across the app — including pay splits, balances, and parts charges.
                    </p>
                  </div>
                </div>
                <a
                  href="/app-reference-handbook.pdf"
                  download
                  className={buttonVariants({ variant: "default" })}
                >
                  <Download className="h-4 w-4 mr-2" /> Download Handbook (PDF)
                </a>
              </CardContent>
            </Card>
          </TabsContent>
          </div>
        </Tabs>

      </main>
    </div>
  );
}
