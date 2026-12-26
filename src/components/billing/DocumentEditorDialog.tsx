import { useEffect, useMemo, useState, type ReactNode } from "react";
import { DndContext, closestCenter, MouseSensor, TouchSensor, KeyboardSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { reorderBillingItems } from "@/lib/billingItemOrder";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { doubleTap, DOUBLE_TAP_ROW } from "@/lib/doubleTap";
import { Plus, Trash2, BookmarkPlus, UserPlus, X, ChevronsUpDown, GripVertical } from "lucide-react";
import { computeDeposit, type DepositType } from "@/lib/deposit";
import { ProductPhotoThumb } from "./ProductPhotoThumb";
import { loadProductCategories, loadProducts, createProduct, type Product, type ProductCategory } from "@/lib/products";
import { JobPhotosField } from "@/components/JobPhotosField";
import { loadBillingTemplates, type BillingTemplate } from "@/lib/settings";
import { toast } from "sonner";
import { ProductPicker } from "./ProductPicker";
import { addOrIncrement, recentProducts } from "@/lib/productSearch";
import type { SmartDraftResult } from "./SmartCreateBox";
import {
  computeTotals, docDiscountAmounts, emptyItem, itemNet, loadItems, makeId, money,
  newDoc, nextDocNumber, saveDocument, loadSenderProfiles, saveSenderProfile,
  type BillingDoc, type BillingItem, type DiscountRule, type DocKind, type SenderProfile,
} from "@/lib/billing";

type ClientRow = { id: string; name: string; phone: string | null; email: string | null; address: string | null };
type JobRow = { id: string; po_number: string | null; job_date: string | null; address: string | null; price: number | null };

type EditorItem = BillingItem & { dragId: string };

function editorItem(item: BillingItem): EditorItem {
  return { ...item, dragId: item.id || makeId() };
}

function SortableItem({ id, index, children }: { id: string; index: number; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      {...doubleTap((row) => row.querySelector<HTMLElement>("[data-line-name]")?.focus())}
      className={`${DOUBLE_TAP_ROW} relative rounded-md border p-2 space-y-2 ${isDragging ? "z-10 bg-background shadow-lg" : ""}`}>
      <Button ref={setActivatorNodeRef} type="button" variant="ghost" size="icon"
        className="h-10 w-10 touch-none cursor-grab active:cursor-grabbing"
        aria-label={`Reorder line item ${index + 1}`} {...attributes} {...listeners}>
        <GripVertical className="h-5 w-5" />
      </Button>
      {children}
    </div>
  );
}

export type SavedDocResult = {
  id: string;
  isNew: boolean;
  /** The job the saved document is linked to, if any. */
  jobId: string | null;
  unsavedItems: { name: string; description: string; unit_price: number }[];
};

interface Props {
  kind: DocKind;
  doc?: BillingDoc;
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
  initialDraft?: SmartDraftResult | null;
  onSaved: (res?: SavedDocResult) => void;
  presetJobId?: string | null;
}

export function DocumentEditorDialog({ kind, doc, trigger, open: controlledOpen, onOpenChange, initialDraft, onSaved, presetJobId }: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = (v: boolean) => {
    if (onOpenChange) onOpenChange(v);
    else setInternalOpen(v);
  };
  const activeKind: DocKind = initialDraft?.kind ?? doc?.kind ?? kind;
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<BillingDoc>(doc ?? newDoc(activeKind, ""));
  const [items, setItems] = useState<EditorItem[]>([]);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [templates, setTemplates] = useState<BillingTemplate[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [cats, setCats] = useState<ProductCategory[]>([]);
  const [catFilter, setCatFilter] = useState<string>("all");
  const [recentNames, setRecentNames] = useState<string[]>([]);
  const recent = useMemo(() => recentProducts(recentNames, products), [recentNames, products]);
  const [addingClient, setAddingClient] = useState(false);
  const [newClient, setNewClient] = useState({ name: "", phone: "", email: "", address: "" });
  const [creatingClient, setCreatingClient] = useState(false);
  const [senders, setSenders] = useState<SenderProfile[]>([]);
  const [senderOpen, setSenderOpen] = useState(false);
  const [clientOpen, setClientOpen] = useState(false);
  const [saveSender, setSaveSender] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAddingClient(false);
    setClientOpen(false);
    setSaveSender(false);
    loadSenderProfiles().then(setSenders).catch(() => setSenders([]));
    (supabase as any).from("clients").select("id,name,phone,email,address").order("name")
      .then(({ data }: any) => setClients((data as ClientRow[]) || []));
    (supabase as any).from("jobs").select("id,po_number,job_date,address,price")
      .order("created_at", { ascending: false }).limit(300)
      .then(({ data }: any) => setJobs((data as JobRow[]) || []));

    loadProducts().then(setProducts);
    (supabase as any).from("billing_items").select("item_name").not("item_name", "is", null)
      .order("created_at", { ascending: false }).limit(200)
      .then(({ data }: any) => setRecentNames(((data as { item_name: string | null }[]) || []).map((r) => r.item_name || "")));
    loadProductCategories().then(setCats);
    loadBillingTemplates().then(setTemplates);
    if (doc?.id) {
      setForm(doc);
      loadItems(doc.id).then((rows) => setItems((rows.length ? rows : [emptyItem(0)]).map(editorItem)));
    } else {
      Promise.all([nextDocNumber(activeKind), loadBillingTemplates()]).then(([n, tpl]) => {
        setTemplates(tpl);
        const pick = (k: "notes" | "terms") =>
          tpl.find((t) => t.kind === k && t.isDefault && (t.appliesTo === "both" || t.appliesTo === activeKind))?.body ?? null;
        const base = { ...newDoc(activeKind, n), job_id: presetJobId ?? null, notes: pick("notes"), terms: pick("terms") };
        if (initialDraft) {
          setForm({
            ...base,
            client_id: initialDraft.client_id,
            client_name: initialDraft.client_name,
            client_email: initialDraft.client_email,
            client_phone: initialDraft.client_phone,
            client_address: initialDraft.client_address,
            notes: initialDraft.notes || base.notes,
            tax_rate: initialDraft.tax_rate,
            discounts: initialDraft.discounts,
            ...(initialDraft.issue_date ? { issue_date: initialDraft.issue_date } : {}),
            ...(initialDraft.sender
              ? {
                  sender_profile_id: initialDraft.sender.id,
                  sender_name: initialDraft.sender.name,
                  sender_phone: initialDraft.sender.phone,
                  sender_email: initialDraft.sender.email,
                  sender_address: initialDraft.sender.address,
                  sender_website: initialDraft.sender.website,
                }
              : {}),
          });
        } else {
          setForm(base);
        }
      });
      setItems((initialDraft?.items.length ? initialDraft.items : [emptyItem(0)]).map(editorItem));
    }
  }, [open, doc, activeKind, presetJobId, initialDraft]);

  const totals = useMemo(() => computeTotals(items, form.discounts, form.tax_rate), [items, form.discounts, form.tax_rate]);
  const docAmounts = useMemo(() => docDiscountAmounts(items, form.discounts), [items, form.discounts]);
  const deposit = computeDeposit(totals.total, form.deposit_type, form.deposit_value);
  const senderLabel =
    senders.find((p) => p.id === form.sender_profile_id)?.name ||
    (form.sender_name?.trim() ? "Custom sender" : "My business (default)");
  const clientLabel = form.client_id
    ? clients.find((c) => c.id === form.client_id)?.name || form.client_name || "Select client"
    : "— None —";

  /** Fill the sender fields from a saved profile, or clear them to use the default business header. */
  function pickSender(p: SenderProfile | null) {
    setForm((prev) => ({
      ...prev,
      sender_profile_id: p?.id ?? null,
      sender_name: p?.name ?? null,
      sender_phone: p?.phone ?? null,
      sender_email: p?.email ?? null,
      sender_address: p?.address ?? null,
      sender_website: p?.website ?? null,
    }));
    setSenderOpen(false);
  }

  const set = <K extends keyof BillingDoc>(k: K, v: BillingDoc[K]) => setForm((p) => ({ ...p, [k]: v }));

  function pickClient(c: ClientRow | null) {
    if (!c) {
      set("client_id", null);
    } else {
      setForm((p) => ({
        ...p,
        client_id: c.id,
        client_name: c.name,
        client_email: c.email,
        client_phone: c.phone,
        client_address: c.address,
      }));
    }
    setClientOpen(false);
  }

  function updateItem(idx: number, patch: Partial<BillingItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  /** Add a line by name, or +1 qty when a line with that name is already there. Blank starter lines are dropped. */
  function addLine(name: string, fields: Partial<BillingItem>) {
    setItems((prev) => {
      const base = prev.filter((i) => i.name.trim() || i.description.trim() || Number(i.unit_price));
      return addOrIncrement(base, name, (i) => editorItem({ ...emptyItem(i), name, ...fields }));
    });
  }

  function addFromCatalog(p: Product) {
    addLine(p.name, {
      description: p.description || "",
      unit_price: Number(p.unit_price) || 0,
      photo_path: p.photo_path || null,
    });
  }

  function addCustomLine(text: string) {
    addLine(text, {});
  }

  async function saveItemToCatalog(it: BillingItem) {
    const name = (it.name || it.description).trim();
    if (!name) return toast.error("Add an item name first");
    try {
      const created = await createProduct({
        name,
        description: it.description.trim() || null,
        unit_price: Number(it.unit_price) || 0,
        category_id: catFilter !== "all" ? catFilter : null,
      });
      if (created) setProducts((p) => [...p, created]);
      toast.success("Added to catalog");
    } catch (e: any) {
      toast.error(e?.message || "Failed to add to catalog");
    }
  }

  async function handleQuickCreateClient() {
    const name = newClient.name.trim();
    if (!name) { toast.error("Client name is required."); return; }
    setCreatingClient(true);
    try {
      const { data: user } = await supabase.auth.getUser();
      const { data, error } = await (supabase as any)
        .from("clients")
        .insert({
          name,
          phone: newClient.phone.trim() || null,
          email: newClient.email.trim() || null,
          address: newClient.address.trim() || null,
          created_by: user?.user?.id ?? null,
        })
        .select("id,name,phone,email,address")
        .single();
      if (error) throw error;
      const created = data as ClientRow;
      setClients((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setForm((p) => ({
        ...p,
        client_id: created.id,
        client_name: created.name,
        client_email: created.email,
        client_phone: created.phone,
        client_address: created.address,
      }));
      setNewClient({ name: "", phone: "", email: "", address: "" });
      setAddingClient(false);
      toast.success(`Client "${created.name}" added`);
    } catch (e: any) {
      toast.error(e?.message || "Failed to add client");
    } finally {
      setCreatingClient(false);
    }
  }

  function addDiscount() {
    const d: DiscountRule = { id: makeId(), label: "Discount", type: "percent", value: 0 };
    set("discounts", [...(form.discounts || []), d]);
  }

  function updateDiscount(id: string, patch: Partial<DiscountRule>) {
    set("discounts", (form.discounts || []).map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }

  async function save() {
    const validItems = items.filter((i) => i.name.trim() || i.description.trim() || Number(i.unit_price));
    if (validItems.length === 0) {
      toast.error("Add at least one line item.");
      return;
    }
    setSaving(true);
    try {
      const isNew = !doc?.id;
      let toSave = form;
      if (saveSender && form.sender_name?.trim()) {
        const profileId = await saveSenderProfile({
          id: form.sender_profile_id,
          name: form.sender_name,
          phone: form.sender_phone,
          email: form.sender_email,
          address: form.sender_address,
          website: form.sender_website,
        });
        toSave = { ...form, sender_profile_id: profileId };
      }
      const savedId = await saveDocument(toSave, validItems);
      const existingNames = new Set(products.map((p) => p.name.trim().toLowerCase()));
      const unsavedItems = validItems
        .map((i) => ({
          name: (i.name || i.description).trim(),
          description: i.description.trim(),
          unit_price: Number(i.unit_price) || 0,
        }))
        .filter((i) => i.name && !existingNames.has(i.name.toLowerCase()));
      toast.success(`${activeKind === "estimate" ? "Estimate" : "Invoice"} saved`);
      setOpen(false);
      onSaved({ id: savedId, isNew, jobId: toSave.job_id || null, unsavedItems });
    } catch (e: any) {
      toast.error(e?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto w-[calc(100vw-1rem)] sm:w-[calc(100%-2rem)]">
        <DialogHeader>
          <DialogTitle>
            {doc?.id ? "Edit" : "New"} {activeKind === "estimate" ? "estimate" : "invoice"} {form.doc_number && `· ${form.doc_number}`}
          </DialogTitle>
        </DialogHeader>

        {!doc?.id && initialDraft?.fromJob && (
          <p className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-foreground">
            Filled from job — review before sending
          </p>
        )}

        <div className="rounded-md border p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label className="text-sm font-medium">Sender company</Label>
            <Popover open={senderOpen} onOpenChange={setSenderOpen}>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="w-full sm:w-64 justify-between font-normal">
                  <span className="truncate">{senderLabel}</span>
                  <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-0" align="end">
                <Command>
                  <CommandInput placeholder="Search companies…" />
                  <CommandList>
                    <CommandEmpty>No company found.</CommandEmpty>
                    <CommandGroup>
                      <CommandItem value="My business (default)" onSelect={() => pickSender(null)}>My business (default)</CommandItem>
                      {senders.map((p) => (
                        <CommandItem key={p.id} value={`${p.name} ${p.id}`} onSelect={() => pickSender(p)}>{p.name}</CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input placeholder="Company name" value={form.sender_name || ""} onChange={(e) => set("sender_name", e.target.value)} />
            <Input placeholder="Phone" value={form.sender_phone || ""} onChange={(e) => set("sender_phone", e.target.value)} />
            <Input placeholder="Email" type="email" value={form.sender_email || ""} onChange={(e) => set("sender_email", e.target.value)} />
            <Input placeholder="Website" value={form.sender_website || ""} onChange={(e) => set("sender_website", e.target.value)} />
            <Input className="sm:col-span-2" placeholder="Address" value={form.sender_address || ""} onChange={(e) => set("sender_address", e.target.value)} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs">
              <Checkbox checked={saveSender} disabled={!form.sender_name?.trim()} onCheckedChange={(v) => setSaveSender(!!v)} />
              Save as company profile
            </label>
            <span className="text-[11px] text-muted-foreground">Leave the name empty to use your default header.</span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between mb-1">
              <Label className="text-xs">Client</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={() => setAddingClient((v) => !v)}
              >
                <UserPlus className="h-3 w-3 mr-1" /> {addingClient ? "Cancel" : "New client"}
              </Button>
            </div>
            <Popover open={clientOpen} onOpenChange={setClientOpen}>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" className="w-full justify-between font-normal">
                  <span className="truncate">{clientLabel}</span>
                  <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-0">
                <Command>
                  <CommandInput placeholder="Search name, phone or email…" />
                  <CommandList>
                    <CommandEmpty>No client found.</CommandEmpty>
                    <CommandGroup>
                      <CommandItem value="__none__" onSelect={() => pickClient(null)}>— None —</CommandItem>
                      {clients.map((c) => (
                        <CommandItem
                          key={c.id}
                          value={`${c.name} ${c.phone ?? ""} ${c.email ?? ""} ${c.id}`}
                          onSelect={() => pickClient(c)}
                        >
                          <span className="truncate">{c.name}</span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {addingClient && (
              <div className="mt-2 rounded-md border bg-muted/40 p-2.5 space-y-2">
                <Input placeholder="Client name *" value={newClient.name} onChange={(e) => setNewClient((p) => ({ ...p, name: e.target.value }))} className="h-8 text-xs" />
                <div className="grid grid-cols-2 gap-1.5">
                  <Input placeholder="Phone" value={newClient.phone} onChange={(e) => setNewClient((p) => ({ ...p, phone: e.target.value }))} className="h-8 text-xs" />
                  <Input placeholder="Email" type="email" value={newClient.email} onChange={(e) => setNewClient((p) => ({ ...p, email: e.target.value }))} className="h-8 text-xs" />
                </div>
                <Input placeholder="Address" value={newClient.address} onChange={(e) => setNewClient((p) => ({ ...p, address: e.target.value }))} className="h-8 text-xs" />
                <Button type="button" size="sm" className="h-7 text-xs w-full" onClick={handleQuickCreateClient} disabled={creatingClient}>
                  {creatingClient ? "Adding…" : "Save & select client"}
                </Button>
              </div>
            )}
          </div>
          <div>
            <Label className="text-xs">Linked job (optional)</Label>
            <Select
              value={form.job_id || "__none__"}
              onValueChange={(id) => set("job_id", id === "__none__" ? null : id)}
            >
              <SelectTrigger><SelectValue placeholder="No job linked" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">— None —</SelectItem>
                {jobs.map((j) => (
                  <SelectItem key={j.id} value={j.id}>
                    {(j.job_date || "no date")} · {j.po_number || j.address || j.id.slice(0, 6)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Client name (shown on document)</Label>
            <Input value={form.client_name || ""} onChange={(e) => set("client_name", e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">Client email</Label>
            <Input type="email" value={form.client_email || ""} onChange={(e) => set("client_email", e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">Client phone</Label>
            <Input value={form.client_phone || ""} onChange={(e) => set("client_phone", e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-xs">Address</Label>
            <Input
              placeholder="Street, city, state, ZIP"
              value={form.client_address || ""}
              onChange={(e) => set("client_address", e.target.value)}
            />
          </div>
          <div>
            <Label className="text-xs">Issue date</Label>
            <Input type="date" value={form.issue_date || ""} onChange={(e) => set("issue_date", e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">{activeKind === "invoice" ? "Due date" : "Valid until"}</Label>
            <Input type="date" value={form.due_date || ""} onChange={(e) => set("due_date", e.target.value)} />
          </div>
        </div>

        {/* Line items */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <Label className="text-sm font-medium">Line items</Label>
            <div className="flex flex-wrap items-center gap-2">
              <ProductPicker
                products={products}
                cats={cats}
                recent={recent}
                category={catFilter}
                onCategoryChange={setCatFilter}
                onAdd={addFromCatalog}
                onAddCustom={addCustomLine}
              />
              <Button type="button" variant="outline" size="sm" onClick={() => setItems((p) => [...p, editorItem(emptyItem(p.length))])}>
                <Plus className="h-3.5 w-3.5 mr-1" /> One-time item
              </Button>
            </div>
          </div>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
            if (over) setItems((prev) => reorderBillingItems(prev, String(active.id), String(over.id)));
          }}>
          <SortableContext items={items.map((it) => it.dragId)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            {items.map((it, idx) => (
              <SortableItem key={it.dragId} id={it.dragId} index={idx}>
                {it.photo_path && (
                  <div className="flex items-center gap-2">
                    <ProductPhotoThumb path={it.photo_path} alt={it.name || "Item photo"} className="h-12 w-12" />
                    <span className="text-xs text-muted-foreground">Product photo — shown on the document</span>
                    <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs"
                      onClick={() => updateItem(idx, { photo_path: null })}>
                      <X className="h-3.5 w-3.5 mr-1" /> Remove photo
                    </Button>
                  </div>
                )}
                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-12 sm:col-span-6">
                    <Label className="text-[10px] text-muted-foreground">Item name</Label>
                    <Input
                      data-line-name
                      placeholder="e.g. Torsion spring"
                      value={it.name}
                      onChange={(e) => updateItem(idx, { name: e.target.value })}
                    />
                  </div>
                  <div className="col-span-12 sm:col-span-6">
                    <Label className="text-[10px] text-muted-foreground">Description</Label>
                    <Input
                      placeholder="Details shown under the item name"
                      value={it.description}
                      onChange={(e) => updateItem(idx, { description: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-4 sm:col-span-2">
                    <Label className="text-[10px] text-muted-foreground">Qty</Label>
                    <Input type="number" step="0.01" value={it.qty} onChange={(e) => updateItem(idx, { qty: Number(e.target.value) })} />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <Label className="text-[10px] text-muted-foreground">Unit price</Label>
                    <Input type="number" step="0.01" value={it.unit_price} onChange={(e) => updateItem(idx, { unit_price: Number(e.target.value) })} />
                  </div>
                  <div className="col-span-6 sm:col-span-3">
                    <Label className="text-[10px] text-muted-foreground">Discount</Label>
                    <Select value={it.discount_type} onValueChange={(v) => updateItem(idx, { discount_type: v as BillingItem["discount_type"] })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">None</SelectItem>
                        <SelectItem value="fixed">$ Fixed</SelectItem>
                        <SelectItem value="percent">% Percent</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <Label className="text-[10px] text-muted-foreground">Value</Label>
                    <Input
                      type="number" step="0.01" disabled={it.discount_type === "none"}
                      value={it.discount_value}
                      onChange={(e) => updateItem(idx, { discount_value: Number(e.target.value) })}
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-3 flex items-center justify-end gap-1">
                    <span className="text-sm font-medium whitespace-nowrap hidden sm:inline">{money(itemNet(it))}</span>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" title="Save to catalog"
                      onClick={() => saveItemToCatalog(it)}>
                      <BookmarkPlus className="h-3.5 w-3.5" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7"
                      onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}>
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              </SortableItem>
            ))}
          </div>
          </SortableContext>
          </DndContext>
        </div>

        {/* Document discounts */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <Label className="text-sm font-medium">Document discounts</Label>
            <Button type="button" variant="outline" size="sm" onClick={addDiscount}>
              <Plus className="h-3.5 w-3.5 mr-1" /> Add discount
            </Button>
          </div>
          {(form.discounts || []).length === 0 && (
            <p className="text-xs text-muted-foreground">No document-level discounts. You can add as many as you need.</p>
          )}
          <div className="space-y-2">
            {(form.discounts || []).map((d, i) => (
              <div key={d.id} className="grid grid-cols-12 gap-2 items-end rounded-md border p-2">
                <div className="col-span-12 sm:col-span-5">
                  <Label className="text-[10px] text-muted-foreground">Label</Label>
                  <Input value={d.label} onChange={(e) => updateDiscount(d.id, { label: e.target.value })} />
                </div>
                <div className="col-span-6 sm:col-span-3">
                  <Label className="text-[10px] text-muted-foreground">Type</Label>
                  <Select value={d.type} onValueChange={(v) => updateDiscount(d.id, { type: v as "fixed" | "percent" })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fixed">$ Fixed</SelectItem>
                      <SelectItem value="percent">% Percent</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <Label className="text-[10px] text-muted-foreground">Value</Label>
                  <Input type="number" step="0.01" value={d.value} onChange={(e) => updateDiscount(d.id, { value: Number(e.target.value) })} />
                </div>
                <div className="col-span-2 flex items-center justify-between gap-1">
                  <span className="text-sm">-{money(docAmounts[i] || 0)}</span>
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7"
                    onClick={() => set("discounts", form.discounts.filter((x) => x.id !== d.id))}>
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Photos */}
        <div className="mt-4">
          <Label className="text-sm font-medium">Photos</Label>
          <div className="mt-2">
            <JobPhotosField value={form.photos || []} onChange={(paths) => set("photos", paths)} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 mt-4">
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Tax rate (%)</Label>
              <Input type="number" step="0.01" value={form.tax_rate} onChange={(e) => set("tax_rate", Number(e.target.value))} />
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs">Notes</Label>
                <TemplatePicker templates={templates} kind="notes" docKind={activeKind} onPick={(b) => set("notes", b)} />
              </div>
              <Textarea rows={2} value={form.notes || ""} onChange={(e) => set("notes", e.target.value)} />
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs">Terms</Label>
                <TemplatePicker templates={templates} kind="terms" docKind={activeKind} onPick={(b) => set("terms", b)} />
              </div>
              <Textarea rows={2} value={form.terms || ""} onChange={(e) => set("terms", e.target.value)} />
            </div>
            {activeKind === "invoice" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Amount paid</Label>
                  <Input type="number" step="0.01" value={form.amount_paid} onChange={(e) => set("amount_paid", Number(e.target.value))} />
                </div>
                <div>
                  <Label className="text-xs">Payment method</Label>
                  <Input value={form.payment_method || ""} onChange={(e) => set("payment_method", e.target.value)} />
                </div>
              </div>
            )}
          </div>
          <div className="rounded-md border p-3 text-sm space-y-1 h-fit">
            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{money(totals.subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Item discounts</span><span>-{money(totals.itemDiscountTotal)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Document discounts</span><span>-{money(totals.docDiscountTotal)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Tax</span><span>{money(totals.tax_total)}</span></div>
            <div className="flex justify-between border-t pt-1 font-semibold"><span>Total</span><span>{money(totals.total)}</span></div>
            <div className="border-t pt-2 mt-2 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="deposit-switch" className="text-xs">Request deposit</Label>
                <Switch id="deposit-switch" checked={form.deposit_enabled} onCheckedChange={(v) => set("deposit_enabled", !!v)} />
              </div>
              {form.deposit_enabled && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <Select value={form.deposit_type} onValueChange={(v) => set("deposit_type", v as DepositType)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="percent">% Percent</SelectItem>
                        <SelectItem value="amount">$ Fixed</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input type="number" step="0.01" min="0" value={form.deposit_value} onChange={(e) => set("deposit_value", Number(e.target.value))} />
                  </div>
                  <div className="flex justify-between font-medium"><span>Deposit due now</span><span>{money(deposit.deposit)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Balance due upon completion</span><span>{money(deposit.balance)}</span></div>
                </>
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TemplatePicker({
  templates, kind, docKind, onPick,
}: {
  templates: BillingTemplate[];
  kind: "notes" | "terms";
  docKind: DocKind;
  onPick: (body: string) => void;
}) {
  const list = templates.filter((t) => t.kind === kind && (t.appliesTo === "both" || t.appliesTo === docKind));
  if (list.length === 0) return null;
  return (
    <Select value="" onValueChange={(id) => { const t = list.find((x) => x.id === id); if (t) onPick(t.body); }}>
      <SelectTrigger className="h-7 w-[160px] text-xs"><SelectValue placeholder="Use template" /></SelectTrigger>
      <SelectContent>
        {list.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
