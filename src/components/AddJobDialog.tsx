import { useState, useEffect, useRef } from "react";
import { newClientDefaults } from "@/lib/parsedJobDetails";
import { JobBillingLink, JobDocDeposits } from "@/components/billing/JobBillingLink";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { loadPaymentMethods, type PaymentMethod } from "@/lib/settings";
import { DatePickerField } from "@/components/DatePickerField";
import { useAuth } from "@/lib/auth-context";
import { loadFormSchema, defaultStatusName, type CustomField, type StatusDef, loadStatuses } from "@/lib/jobSchema";
import { DynamicField } from "@/components/DynamicField";
import { getCoreFieldsResolved, type CoreFieldOverride, type CoreFieldKey } from "@/lib/coreFields";
import { loadTypeGroups, filterJobTypesByComp, type TypeGroups } from "@/lib/typeGroups";
import { toast } from "sonner";
import { validateAddressForSave } from "@/lib/addressValidation";
import { AddressReviewDialog } from "@/components/AddressReviewDialog";
import { JobInstallationsEditor } from "@/components/JobInstallationsEditor";
import { loadJobInstallations, saveJobInstallations, loadDoorCenters, type JobInstallation, type DoorCenter } from "@/lib/installCatalog";
import { SendMessageDialog } from "@/components/SendMessageDialog";
import { CheckPhotoField } from "@/components/CheckPhotoField";
import { JobPhotosField } from "@/components/JobPhotosField";

import { Send } from "lucide-react";
import { PAYMENT_RECIPIENTS, getJobPayments, resolveDefaultRecipient, type JobPayment, type PaymentRecipient } from "@/lib/jobPayments";
import { loadPaymentDefaults, type PaymentDefaultsSetting } from "@/lib/settings";

type Company = Tables<"companies">;
type Technician = {
  id: string;
  tech_name: string;
  phone_number: string | null;
  city: string | null;
  percentage: number | null;
};
type JobType = { id: string; name: string };
type Installer = { id: string; name: string };
type Client = { id: string; name: string; phone: string | null; address: string | null };

const emptyForm = {
  job_date: "", job_time: "", job_time_end: "", company_id: "", technician_id: "", tech_name: "",
  po_number: "", phone_no: "", address: "", comp_type: "", job_type: "",
  status: "Pending", price: "", co_parts: "", office_parts: "", parts: "", payment: "",
  marketer_collected: false,
  collected_by: "Office" as PaymentRecipient,
  check_no: "", tip: "", cost: "", notes: "", cc_fee: "",
  manual_percentage: "", marketer_percentage: "", created_by: "", maps: "", paid: false,
  installer_id: "", installer_name: "",
  client_id: "",
  tech_pay_mode: "percent" as "percent" | "fixed",
  tech_fixed_amount: "",
  marketer_pay_mode: "percent" as "percent" | "fixed",
  marketer_fixed_amount: "",
  office_pay_mode: "percent" as "percent" | "fixed",
  office_fixed_amount: "",
  deposit_received: false, deposit_amount: "", deposit_date: "",
  deposit_payment_method: "", deposit_check_no: "",
  scheduled_completion_date: "", completed_at_date: "",
  pickup_door_center_id: "",
  show_po_number: false,
  check_front_url: "", check_back_url: "",
};

const SCHEDULED_INSTALL_STATUS = "Scheduled installation";

interface JobDialogProps {
  onJobSaved: () => void;
  job?: Tables<"jobs"> | null;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  prefill?: Partial<typeof emptyForm> & { _companyName?: string; _techName?: string; customer_name?: string; customerNameParsed?: string };
  /** Called with the new job's id right after a new job is saved (not on edits). */
  onJobCreated?: (jobId: string) => void;
}

export function JobDialog({ onJobSaved, job, trigger, open: controlledOpen, onOpenChange, prefill, onJobCreated }: JobDialogProps) {
  const { can, displayName, isAdmin, isManager } = useAuth();
  const canAddForOthers = can("jobs.add_for_others");
  const canSeeMarketerPct = can("marketer.view_percentage");
  const canEditPercentage = can("jobs.edit_percentage");
  const canManageClients = isAdmin || isManager; // techs (role 'user' only) skip client auto-save & picker
  const isEdit = !!job;
  const customerNameParsed = prefill?.customerNameParsed || prefill?.customer_name || (job as any)?.extra_fields?.customerNameParsed || "";
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (v: boolean) => { onOpenChange ? onOpenChange(v) : setInternalOpen(v); };
  const [loading, setLoading] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [jobTypes, setJobTypes] = useState<JobType[]>([]);
  const [installers, setInstallers] = useState<Installer[]>([]);
  const [doorCenters, setDoorCenters] = useState<DoorCenter[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [useManualPercentage, setUseManualPercentage] = useState(false);
  const [useManualMarketerPercentage, setUseManualMarketerPercentage] = useState(false);
  const [newJobType, setNewJobType] = useState("");
  const [editingJobType, setEditingJobType] = useState<JobType | null>(null);
  const [editJobTypeName, setEditJobTypeName] = useState("");
  const [managingJobTypes, setManagingJobTypes] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [paymentDefaults, setPaymentDefaults] = useState<PaymentDefaultsSetting | null>(null);
  const [marketerTypes, setMarketerTypes] = useState<string[]>([]);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [coreOverrides, setCoreOverrides] = useState<CoreFieldOverride[] | null>(null);
  const [statuses, setStatuses] = useState<StatusDef[]>([]);
  const [typeGroups, setTypeGroups] = useState<TypeGroups>({});
  const [extra, setExtra] = useState<Record<string, any>>({});
  const [clientMode, setClientMode] = useState<"skip" | "link" | "new">("skip");
  const [showNewClientPopup, setShowNewClientPopup] = useState(false);
  const [savedJobId, setSavedJobId] = useState<string | null>(null);
  const [newClientForm, setNewClientForm] = useState({ name: "", phone: "", email: "", address: "", notes: "" });
  const [pendingCloseAfterClient, setPendingCloseAfterClient] = useState(false);
  const [addressPrompt, setAddressPrompt] = useState<null | { mode: "suggestion" | "unresolved"; originalAddress: string; suggestion?: string }>(null);
  const submitIntentRef = useRef<null | { event?: React.FormEvent; overrideAddress?: string }>(null);
  

  const [form, setForm] = useState(emptyForm);
  const [installations, setInstallations] = useState<JobInstallation[]>([]);
  const [payments, setPayments] = useState<JobPayment[]>([]);
  const [sendOpen, setSendOpen] = useState(false);

  useEffect(() => {
    if (open) {
      supabase.from("companies").select("*").order("company_name").then(({ data }) => setCompanies(data || []));
      supabase.from("technicians").select("*").order("tech_name").then(({ data }) => setTechnicians((data as Technician[]) || []));
      (supabase as any).from("installers").select("id,name").order("name").then(({ data }: any) => setInstallers((data as Installer[]) || []));
      loadDoorCenters().then(setDoorCenters);
      if (canManageClients) {
        (supabase as any).from("clients").select("id,name,phone,address").order("name").then(({ data }: any) => setClients((data as Client[]) || []));
      }
      (supabase as any).from("marketer_types").select("name").order("name").then(({ data }: any) => {
        setMarketerTypes(((data as { name: string }[]) || []).map((t) => t.name));
      });
      fetchJobTypes();
      loadPaymentMethods().then((m) => setPaymentMethods(m));
      loadPaymentDefaults().then(setPaymentDefaults).catch(() => {});
      loadFormSchema().then((s) => { setCustomFields(s.fields); setCoreOverrides(s.core); });
      loadStatuses().then((s) => setStatuses(s));
      loadTypeGroups().then((g) => setTypeGroups(g));
      const seedExtra = (isEdit && job ? ((job as any).extra_fields || {}) : {}) as Record<string, any>;
      setExtra(seedExtra);

      if (isEdit && job) {
        setForm({
          job_date: job.job_date || "",
          job_time: ((job as any).job_time || "").slice(0, 5),
          job_time_end: ((job as any).job_time_end || "").slice(0, 5),
          company_id: job.company_id || "",
          technician_id: "",
          tech_name: job.tech_name || "",
          po_number: job.po_number || "",
          phone_no: job.phone_no || "",
          address: job.address || "",
          comp_type: job.comp_type || "",
          job_type: job.job_type || "",
          status: job.status || "Pending",
          price: job.price?.toString() || "",
          co_parts: job.co_parts?.toString() || "",
          office_parts: (job as any).office_parts?.toString() || "",
          parts: job.parts?.toString() || "",
          payment: job.payment || "",
          marketer_collected: !!(job as any).marketer_collected,
          collected_by: (((job as any).extra_fields?.collected_by as PaymentRecipient) ||
            ((job as any).marketer_collected ? "Marketer" : "Office")) as PaymentRecipient,
          check_no: job.check_no || "",
          tip: job.tip?.toString() || "",
          cost: job.cost?.toString() || "",
          notes: job.notes || "",
          cc_fee: job.cc_fee?.toString() || "",
          manual_percentage: job.manual_percentage?.toString() || "",
          marketer_percentage: "",
          created_by: job.created_by || "",
          maps: job.maps || "",
          paid: job.paid || false,
          installer_id: (job as any).installer_id || "",
          installer_name: (job as any).installer_name || "",
          client_id: (job as any).client_id || "",
          tech_pay_mode: ((job as any).tech_pay_mode === "fixed" ? "fixed" : "percent") as "percent" | "fixed",
          tech_fixed_amount: (job as any).tech_fixed_amount != null ? String((job as any).tech_fixed_amount) : "",
          marketer_pay_mode: ((job as any).marketer_pay_mode === "fixed" ? "fixed" : "percent") as "percent" | "fixed",
          marketer_fixed_amount: (job as any).marketer_fixed_amount != null ? String((job as any).marketer_fixed_amount) : "",
          office_pay_mode: ((job as any).office_pay_mode === "fixed" ? "fixed" : "percent") as "percent" | "fixed",
          office_fixed_amount: (job as any).office_fixed_amount != null ? String((job as any).office_fixed_amount) : "",
          deposit_received: !!(job as any).deposit_received,
          deposit_amount: (job as any).deposit_amount != null ? String((job as any).deposit_amount) : "",
          deposit_date: (job as any).deposit_date || "",
          deposit_payment_method: (job as any).deposit_payment_method || "",
          deposit_check_no: (job as any).deposit_check_no || "",
          scheduled_completion_date: (job as any).scheduled_completion_date || "",
          completed_at_date: (job as any).completed_at_date || "",
          pickup_door_center_id: (job as any).pickup_door_center_id || "",
          show_po_number: !!(job as any).po_number,
          check_front_url: ((job as any).extra_fields?.check_front_url) || "",
          check_back_url: ((job as any).extra_fields?.check_back_url) || "",
        });
        setUseManualPercentage(!!job.manual_percentage);
        loadJobInstallations(job.id).then(setInstallations);
        setPayments(getJobPayments(job));
        setUseManualMarketerPercentage(false);
      } else {
        const seedStatus = statuses.length ? defaultStatusName(statuses) : "Pending";
        setForm({ ...emptyForm, status: seedStatus, ...(prefill || {}) } as typeof emptyForm);
        setInstallations([]);
        setPayments([]);
        setUseManualPercentage(false);
        setUseManualMarketerPercentage(false);
        // A prefilled client (e.g. job created from an estimate/invoice) stays linked on save.
        setClientMode(prefill?.client_id ? "link" : "skip");
        // Resolve company by name from prefill if id not provided
        if (prefill?._companyName && !prefill.company_id) {
          supabase.from("companies").select("*").then(({ data }) => {
            const match = (data || []).find((c) =>
              c.company_name?.toLowerCase() === prefill._companyName!.toLowerCase()
            );
            if (match) {
              const matchType = Array.isArray(match.company_type)
                ? (match.company_type[0] || "")
                : (match.company_type || "");
              setForm((prev) => ({
                ...prev,
                company_id: match.id,
                comp_type: matchType || prev.comp_type,
                manual_percentage: prev.manual_percentage || (match.percentage?.toString() ?? "50"),
              }));
            }
          });
        }
      }
    }
  }, [open]);

  // When user lacks "jobs.add_for_others", auto-assign technician to themselves on new jobs
  useEffect(() => {
    if (canAddForOthers || isEdit || !open || technicians.length === 0) return;
    if (form.technician_id) return;
    const myName = (displayName || "").trim().toLowerCase();
    if (!myName) return;
    const me = technicians.find((t) => (t.tech_name || "").trim().toLowerCase() === myName);
    if (me) {
      setForm((prev) => ({
        ...prev,
        technician_id: me.id,
        tech_name: me.tech_name,
        manual_percentage: useManualPercentage ? prev.manual_percentage : (me.percentage ?? 50).toString(),
      }));
    }
  }, [canAddForOthers, isEdit, open, technicians, displayName]);

  // New jobs: pre-fill who collects based on Settings → Payment Collection
  // (marketer rule → technician rule → general default).
  useEffect(() => {
    if (isEdit || !open || !paymentDefaults) return;
    const marketer = companies.find((c) => c.id === form.company_id)?.company_name || "";
    const rec = resolveDefaultRecipient(paymentDefaults, marketer, form.tech_name);
    setForm((prev) =>
      prev.collected_by === rec
        ? prev
        : { ...prev, collected_by: rec, marketer_collected: rec === "Marketer" }
    );
  }, [isEdit, open, paymentDefaults, companies, form.company_id, form.tech_name]);


  async function fetchJobTypes() {
    const { data } = await supabase.from("job_types").select("*").order("name");
    setJobTypes((data as JobType[]) || []);
  }

  function update(field: string, value: string | boolean) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function addPayment() {
    setPayments((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        amount: 0,
        recipient: form.collected_by,
        method: form.payment || "",
        check_no: "",
        check_front_url: "",
        check_back_url: "",
        date: form.job_date || "",
      },
    ]);
  }

  function updatePayment(id: string, patch: Partial<JobPayment>) {
    setPayments((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  function removePayment(id: string) {
    setPayments((prev) => prev.filter((p) => p.id !== id));
  }

  // Drop blank rows and coerce amounts to numbers before persisting.
  function cleanPayments(list: JobPayment[]): JobPayment[] {
    return list
      .filter((p) => (Number(p.amount) || 0) !== 0 || p.method || p.check_no)
      .map((p) => {
        const isCheck = (p.method || "").toLowerCase().includes("check");
        return {
          id: p.id,
          amount: Number(p.amount) || 0,
          recipient: p.recipient,
          method: p.method || "",
          check_no: isCheck ? (p.check_no || null) : null,
          check_front_url: isCheck ? (p.check_front_url || null) : null,
          check_back_url: isCheck ? (p.check_back_url || null) : null,
          date: p.date || null,
          ...(p.collected_by ? { collected_by: p.collected_by } : {}),
        };
      });
  }


  function feePercentFor(methodName: string): number {
    const m = paymentMethods.find((p) => p.name === methodName);
    return typeof m?.feePercent === "number" ? m.feePercent : 0;
  }

  function handleCompanyChange(companyId: string) {
    const company = companies.find(c => c.id === companyId);
    const firstType = Array.isArray(company?.company_type)
      ? (company!.company_type[0] || "")
      : (company?.company_type || "");
    setForm((prev) => ({
      ...prev,
      company_id: companyId,
      comp_type: firstType || prev.comp_type,
      manual_percentage: !useManualPercentage && company?.percentage != null
        ? company.percentage.toString()
        : prev.manual_percentage,
    }));
  }

  async function addJobType() {
    if (!newJobType.trim()) return;
    await supabase.from("job_types").insert({ name: newJobType.trim() } as any);
    setNewJobType("");
    fetchJobTypes();
  }

  async function updateJobType(id: string, name: string) {
    if (!name.trim()) return;
    await supabase.from("job_types").update({ name: name.trim() } as any).eq("id", id);
    setEditingJobType(null);
    fetchJobTypes();
  }

  async function deleteJobType(id: string) {
    await supabase.from("job_types").delete().eq("id", id);
    fetchJobTypes();
  }

  async function completeSubmit(overrideAddress?: string) {
    setLoading(true);

    const selectedCompany = companies.find(c => c.id === form.company_id);
    const marketerPctRaw = useManualMarketerPercentage && form.marketer_percentage
      ? parseFloat(form.marketer_percentage)
      : (selectedCompany?.percentage ?? 50);
    const techPctRaw = form.manual_percentage ? parseFloat(form.manual_percentage) : 50;

    const price = form.price ? parseFloat(form.price) : null;
    const coParts = form.co_parts ? parseFloat(form.co_parts) : 0;
    const officeParts = form.office_parts ? parseFloat(form.office_parts) : 0;
    const parts = form.parts ? parseFloat(form.parts) : 0;
    const tip = form.tip ? parseFloat(form.tip) : 0;
    const ccFee = form.cc_fee ? parseFloat(form.cc_fee) : 0;
    const cost = form.cost ? parseFloat(form.cost) : 0;
    const isCard = form.payment?.toLowerCase() === "card" || form.payment?.toLowerCase() === "credit card";

    // Revenue = Price - all parts - Tip (- CC Fee if card)
    const revenue = (price ?? 0) - coParts - officeParts - parts - tip - (isCard ? ccFee : 0);
    const marketerPct = marketerPctRaw / 100;
    const techPct = techPctRaw / 100;

    const isFixedTech = form.tech_pay_mode === "fixed";
    const techFixed = isFixedTech && form.tech_fixed_amount ? parseFloat(form.tech_fixed_amount) : 0;
    const isFixedMarketer = form.marketer_pay_mode === "fixed";
    const marketerFixed = isFixedMarketer && form.marketer_fixed_amount ? parseFloat(form.marketer_fixed_amount) : 0;
    const isFixedOffice = form.office_pay_mode === "fixed";
    const officeFixed = isFixedOffice && form.office_fixed_amount ? parseFloat(form.office_fixed_amount) : 0;

    const marketerBase = isFixedMarketer ? marketerFixed : revenue * marketerPct;
    const techBase = isFixedTech ? techFixed : revenue * techPct;
    const officeBase = isFixedOffice
      ? officeFixed
      : revenue * Math.max(0, 1 - marketerPct - techPct);

    const totalMarketer = Math.round((marketerBase + coParts) * 100) / 100;
    const totalTech = Math.round((techBase + parts + tip) * 100) / 100;
    const totalOffice = Math.round((officeBase + officeParts) * 100) / 100;

    const payload: any = {
      job_date: form.job_date || null,
      job_time: form.job_time ? `${form.job_time}:00` : null,
      job_time_end: form.job_time_end ? `${form.job_time_end}:00` : null,
      company_id: form.company_id || null,
      company_1: selectedCompany?.company_name || null,
      tech_name: form.tech_name || null,
      po_number: form.po_number || null,
      phone_no: form.phone_no || null,
      address: (overrideAddress ?? form.address) || null,
      comp_type: form.comp_type || null,
      job_type: form.job_type || null,
      status: (form.job_date && (!form.status || form.status === "Pending")) ? "Scheduled" : (form.status || "Pending"),
      price,
      co_parts: coParts,
      office_parts: officeParts,
      parts,
      payment: form.payment || null,
      marketer_collected: form.collected_by === "Marketer",
      check_no: form.check_no || null,
      tip,
      cost,
      notes: form.notes || null,
      cc_fee: ccFee,
      manual_percentage: techPctRaw,
      tech_pay_mode: form.tech_pay_mode,
      tech_fixed_amount: techFixed,
      marketer_pay_mode: form.marketer_pay_mode,
      marketer_fixed_amount: marketerFixed,
      office_pay_mode: form.office_pay_mode,
      office_fixed_amount: officeFixed,
      created_by: form.created_by || null,
      maps: form.maps || null,
      paid: form.paid,
      total_tech: totalTech,
      total_office: totalOffice,
      total_marketer: totalMarketer,
      installer_id: form.installer_id || null,
      installer_name: form.installer_name || null,
      pickup_door_center_id: form.pickup_door_center_id || null,
      extra_fields: {
        ...(extra || {}),
        ...(customerNameParsed ? { customerNameParsed } : {}),
        ...(form.payment?.toLowerCase().includes("check")
          ? { check_front_url: form.check_front_url || null, check_back_url: form.check_back_url || null }
          : { check_front_url: null, check_back_url: null }),
        payments: cleanPayments(payments),
        collected_by: form.collected_by,
      },
      deposit_received: !!form.deposit_received,
      deposit_amount: form.deposit_amount ? parseFloat(form.deposit_amount) : 0,
      deposit_date: form.deposit_date || null,
      deposit_payment_method: form.deposit_received ? (form.deposit_payment_method || null) : null,
      deposit_check_no: form.deposit_received && form.deposit_payment_method?.toLowerCase().includes("check")
        ? (form.deposit_check_no || null)
        : null,
      scheduled_completion_date: form.scheduled_completion_date || null,
      completed_at_date: form.completed_at_date
        || (form.status === "Completed" && !(isEdit && (job as any)?.completed_at_date)
            ? new Date().toISOString().slice(0, 10)
            : null),
    };

    // Client linking based on clientMode
    if (canManageClients) {
      if (clientMode === "link" && form.client_id) {
        payload.client_id = form.client_id;
      }
      // "new" mode: save job first, then show popup to create client
    }

    let error;
    let insertedJobId: string | null = null;
    if (isEdit && job) {
      ({ error } = await supabase.from("jobs").update(payload).eq("id", job.id));
      insertedJobId = job.id;
    } else {
      const res = await supabase.from("jobs").insert(payload).select("id").single();
      error = res.error;
      insertedJobId = res.data?.id ?? null;
    }

    setLoading(false);
    if (!error) {
      if (!isEdit && insertedJobId) onJobCreated?.(insertedJobId);
      if (insertedJobId) {
        try { await saveJobInstallations(insertedJobId, installations); } catch {}
        // Fire deterministic automations (no AI, no credits).
        try {
          const { data: saved } = await supabase.from("jobs").select("*").eq("id", insertedJobId).maybeSingle();
          if (saved) {
            const { runJobAutomations } = await import("@/lib/automationRunner");
            await runJobAutomations(saved as any, isEdit && job ? (job as any) : null);
          }
        } catch {}
      }
      if (canManageClients && clientMode === "new" && !isEdit && insertedJobId) {
        const seedName = newClientDefaults(customerNameParsed, form.phone_no, overrideAddress ?? form.address).name || ((overrideAddress ?? form.address)?.split(",")[0]?.trim()) || form.phone_no || "";
        const seedAddress = (overrideAddress ?? form.address) || "";
        setPendingCloseAfterClient(true);
        // Close parent dialog first, then open the follow-up popup once Radix
        // has fully unmounted the previous one (avoids stuck pointer-events).
        setOpen(false);
        onJobSaved();
        setTimeout(() => {
          setSavedJobId(insertedJobId);
          setNewClientForm({
            name: seedName,
            phone: form.phone_no || "",
            email: "",
            address: seedAddress,
            notes: "",
          });
          setShowNewClientPopup(true);
        }, 150);
        return;
      }

      setOpen(false);
      onJobSaved();
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.status === SCHEDULED_INSTALL_STATUS && canManageClients) {
      const hasLinkedClient = !!form.client_id;
      const willCreateClient = clientMode === "new";
      const existingClientName = clients.find((c) => c.id === form.client_id)?.name?.trim();
      if (!hasLinkedClient && !willCreateClient && !existingClientName) {
        toast.error("Client name is required for door installation jobs.");
        return;
      }
    }
    if (form.payment?.toLowerCase().includes("check") && !isAdmin) {
      if (!form.check_front_url || !form.check_back_url) {
        toast.error("Please upload both the front and back photos of the check.");
        return;
      }
    }
    const review = await validateAddressForSave(form.address || "");
    if (review.status === "suggestion") {
      submitIntentRef.current = { event: e, overrideAddress: review.finalAddress };
      setAddressPrompt({ mode: "suggestion", originalAddress: review.originalAddress, suggestion: review.suggestion });
      return;
    }
    if (review.status === "unresolved") {
      submitIntentRef.current = { event: e, overrideAddress: review.finalAddress };
      setAddressPrompt({ mode: "unresolved", originalAddress: review.originalAddress });
      return;
    }
    await completeSubmit(review.finalAddress);
  }

  function closeClientPopup() {
    setShowNewClientPopup(false);
    setSavedJobId(null);
    setPendingCloseAfterClient(false);
  }

  const selectedCompany = companies.find(c => c.id === form.company_id);

  return (
    <>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || <Button><Plus className="h-4 w-4 mr-2" /> Add Job</Button>}
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} className="max-w-2xl w-[calc(100vw-0.5rem)] sm:w-[calc(100%-2rem)] max-h-[92vh] sm:max-h-[85vh] overflow-y-auto p-3 sm:p-6">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Job" : "Add New Job"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4 mt-4">
          {(() => {
            const resolved = getCoreFieldsResolved(coreOverrides);
            const isSchedInstall = form.status === SCHEDULED_INSTALL_STATUS;
            const forceKeys: CoreFieldKey[] = isSchedInstall
              ? (["installer", "job_date", "technician_id"] as CoreFieldKey[])
              : [];
            const visible = resolved.filter((f) => f.visibleInForm || forceKeys.includes(f.key));
            const labelOf = (k: CoreFieldKey) => resolved.find((f) => f.key === k)?.effectiveLabel || k;
            const reqOf = (k: CoreFieldKey) => resolved.find((f) => f.key === k)?.required || false;

            const renderers: Record<CoreFieldKey, () => React.ReactNode> = {
              job_date: () => (
                <div key="job_date" className="space-y-2">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">{labelOf("job_date")}{reqOf("job_date") ? " *" : ""}</label>
                    <DatePickerField value={form.job_date} onChange={(v) => update("job_date", v)} />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-muted-foreground">{form.job_time_end ? "Start time" : "Time"}</label>
                      <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                        Time range
                        <Switch
                          checked={!!form.job_time_end}
                          onCheckedChange={(v) => {
                            if (v) {
                              let end = form.job_time_end;
                              if (!end && form.job_time) {
                                const [h, m] = form.job_time.split(":").map(Number);
                                if (!Number.isNaN(h)) end = `${String((h + 2) % 24).padStart(2, "0")}:${String(m || 0).padStart(2, "0")}`;
                              }
                              update("job_time_end", end || "");
                            } else {
                              update("job_time_end", "");
                            }
                          }}
                        />
                      </label>
                    </div>
                    <Input type="time" value={form.job_time} onChange={(e) => update("job_time", e.target.value)} />
                  </div>
                  {form.job_time_end && (
                    <div>
                      <label className="text-xs font-medium text-muted-foreground">End time</label>
                      <Input type="time" value={form.job_time_end} onChange={(e) => update("job_time_end", e.target.value)} />
                    </div>
                  )}

                </div>
              ),
              company_id: () => (
                <div key="company_id">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("company_id")} *</label>
                  <Select value={form.company_id} onValueChange={handleCompanyChange}>
                    <SelectTrigger><SelectValue placeholder="Select marketer" /></SelectTrigger>
                    <SelectContent>
                      {companies.map(c => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.company_name}{canSeeMarketerPct ? ` (${c.percentage}%)` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ),
              tech_percentage_panel: () => canEditPercentage ? (
                <div key="tech_percentage_panel" className="md:col-span-2 rounded-lg border p-3 bg-muted/30 space-y-2">
                  <div className="flex items-center gap-3">
                    <Checkbox id="manual-pct" checked={useManualPercentage} onCheckedChange={(v) => setUseManualPercentage(!!v)} />
                    <label htmlFor="manual-pct" className="text-sm cursor-pointer flex-1 min-w-0">Override tech pay for this job</label>
                  </div>
                  {!useManualPercentage && (
                    <span className="block text-xs text-muted-foreground">Using tech default %</span>
                  )}
                  {useManualPercentage && (
                    <div className="flex flex-col md:flex-row md:items-center gap-2">
                      <div className="inline-flex rounded-md border bg-background p-0.5 text-xs shrink-0 self-start">
                        <button
                          type="button"
                          className={`px-2.5 py-1 rounded ${form.tech_pay_mode === "percent" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                          onClick={() => update("tech_pay_mode", "percent" as any)}
                        >% Percent</button>
                        <button
                          type="button"
                          className={`px-2.5 py-1 rounded ${form.tech_pay_mode === "fixed" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                          onClick={() => update("tech_pay_mode", "fixed" as any)}
                        >$ Fixed</button>
                      </div>
                      {form.tech_pay_mode === "fixed" ? (
                        <div className="relative flex-1 min-w-0">
                          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
                          <Input type="number" step="0.01" min="0" className="w-full pl-5" placeholder="Amount" value={form.tech_fixed_amount} onChange={(e) => update("tech_fixed_amount", e.target.value)} />
                        </div>
                      ) : (
                        <Input type="number" step="0.001" min="0" max="100" className="flex-1 min-w-0" placeholder="Tech %" value={form.manual_percentage} onChange={(e) => update("manual_percentage", e.target.value)} />
                      )}
                    </div>
                  )}

                </div>
              ) : null,
              marketer_percentage_panel: () => (canSeeMarketerPct && canEditPercentage) ? (
                <div key="marketer_percentage_panel" className="md:col-span-2 rounded-lg border p-3 bg-muted/30 space-y-2">
                  <div className="flex items-center gap-3">
                    <Checkbox id="manual-marketer-pct" checked={useManualMarketerPercentage} onCheckedChange={(v) => setUseManualMarketerPercentage(!!v)} />
                    <label htmlFor="manual-marketer-pct" className="text-sm cursor-pointer flex-1 min-w-0">Override marketer pay for this job</label>
                  </div>
                  {!useManualMarketerPercentage && (
                    <span className="block text-xs text-muted-foreground">
                      Using marketer default {selectedCompany?.percentage != null ? `(${selectedCompany.percentage}%)` : "%"}
                    </span>
                  )}
                  {useManualMarketerPercentage && (
                    <div className="flex flex-col md:flex-row md:items-center gap-2">
                      <div className="inline-flex rounded-md border bg-background p-0.5 text-xs shrink-0 self-start">
                        <button type="button"
                          className={`px-2.5 py-1 rounded ${form.marketer_pay_mode === "percent" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                          onClick={() => update("marketer_pay_mode", "percent" as any)}>% Percent</button>
                        <button type="button"
                          className={`px-2.5 py-1 rounded ${form.marketer_pay_mode === "fixed" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                          onClick={() => update("marketer_pay_mode", "fixed" as any)}>$ Fixed</button>
                      </div>
                      {form.marketer_pay_mode === "fixed" ? (
                        <div className="relative flex-1 min-w-0">
                          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
                          <Input type="number" step="0.01" min="0" className="w-full pl-5" placeholder="Amount" value={form.marketer_fixed_amount} onChange={(e) => update("marketer_fixed_amount", e.target.value)} />
                        </div>
                      ) : (
                        <Input type="number" step="0.01" min="0" max="100" className="flex-1 min-w-0" placeholder="Marketer %" value={form.marketer_percentage} onChange={(e) => update("marketer_percentage", e.target.value)} />
                      )}
                    </div>
                  )}
                </div>
              ) : null,
              office_percentage_panel: () => canEditPercentage ? (
                <div key="office_percentage_panel" className="md:col-span-2 rounded-lg border p-3 bg-muted/30 space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="text-sm flex-1 min-w-0">Office pay</span>
                  </div>
                  <div className="flex flex-col md:flex-row md:items-center gap-2">
                    <div className="inline-flex rounded-md border bg-background p-0.5 text-xs shrink-0 self-start">
                      <button type="button"
                        className={`px-2.5 py-1 rounded ${form.office_pay_mode === "percent" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                        onClick={() => update("office_pay_mode", "percent" as any)}>% Remainder</button>
                      <button type="button"
                        className={`px-2.5 py-1 rounded ${form.office_pay_mode === "fixed" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                        onClick={() => update("office_pay_mode", "fixed" as any)}>$ Fixed</button>
                    </div>
                    {form.office_pay_mode === "fixed" ? (
                      <div className="relative flex-1 min-w-0">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
                        <Input type="number" step="0.01" min="0" className="w-full pl-5" placeholder="Amount" value={form.office_fixed_amount} onChange={(e) => update("office_fixed_amount", e.target.value)} />
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground flex-1 min-w-0">Office gets the remainder of revenue after marketer and tech.</span>
                    )}
                  </div>
                </div>
              ) : null,
              technician_id: () => (
                <div key="technician_id">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("technician_id")}{reqOf("technician_id") ? " *" : ""}</label>
                  <Select
                    value={form.technician_id}
                    disabled={!canAddForOthers && !isEdit}
                    onValueChange={(id) => {
                      update("technician_id", id);
                      const tech = technicians.find(t => t.id === id);
                      if (tech) {
                        update("tech_name", tech.tech_name);
                        if (!useManualPercentage) update("manual_percentage", (tech.percentage ?? 50).toString());
                      }
                    }}
                  >
                    <SelectTrigger><SelectValue placeholder="Select technician" /></SelectTrigger>
                    <SelectContent>
                      {technicians.map(t => (
                        <SelectItem key={t.id} value={t.id}>{t.tech_name} ({t.percentage ?? 50}%)</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!canAddForOthers && !isEdit && (
                    <p className="text-[11px] text-muted-foreground mt-1">You can only add jobs assigned to yourself.</p>
                  )}
                </div>
              ),
              po_number: () => (
                <div key="po_number">
                  <div className="flex items-center gap-3">
                    <Checkbox id="show-po" checked={form.show_po_number} onCheckedChange={(v) => update("show_po_number", !!v)} />
                    <label htmlFor="show-po" className="text-sm cursor-pointer">Has PO Number</label>
                  </div>
                  {form.show_po_number && (
                    <div className="mt-2">
                      <label className="text-xs font-medium text-muted-foreground">{labelOf("po_number")}{reqOf("po_number") ? " *" : ""}</label>
                      <Input value={form.po_number} required={reqOf("po_number")} onChange={(e) => update("po_number", e.target.value)} />
                    </div>
                  )}
                </div>
              ),
              phone_no: () => (
                <div key="phone_no">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("phone_no")}{reqOf("phone_no") ? " *" : ""}</label>
                  <Input value={form.phone_no} required={reqOf("phone_no")} onChange={(e) => update("phone_no", e.target.value)} />
                </div>
              ),
              address: () => (
                <div key="address">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("address")}{reqOf("address") ? " *" : ""}</label>
                  <Input value={form.address} required={reqOf("address")} onChange={(e) => update("address", e.target.value)} />
                </div>
              ),
              comp_type: () => (
                <div key="comp_type">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("comp_type")}{reqOf("comp_type") ? " *" : ""}</label>
                  <Select value={form.comp_type || ""} onValueChange={(v) => update("comp_type", v)}>
                    <SelectTrigger><SelectValue placeholder="Select comp type" /></SelectTrigger>
                    <SelectContent>
                      {marketerTypes.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                      {form.comp_type && !marketerTypes.includes(form.comp_type) && (
                        <SelectItem value={form.comp_type}>{form.comp_type} (missing)</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
              ),
              job_type: () => (
                <div key="job_type">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-muted-foreground">{labelOf("job_type")}{reqOf("job_type") ? " *" : ""}</label>
                    <button type="button" className="text-xs text-primary hover:underline" onClick={() => setManagingJobTypes(!managingJobTypes)}>
                      {managingJobTypes ? "Done" : "Manage"}
                    </button>
                  </div>
                  <Select value={form.job_type} onValueChange={(v) => update("job_type", v)}>
                    <SelectTrigger><SelectValue placeholder="Select job type" /></SelectTrigger>
                    <SelectContent>
                      {filterJobTypesByComp(jobTypes, form.comp_type, typeGroups).map(jt => <SelectItem key={jt.id} value={jt.name}>{jt.name}</SelectItem>)}
                      {form.job_type && !filterJobTypesByComp(jobTypes, form.comp_type, typeGroups).some(jt => jt.name === form.job_type) && (
                        <SelectItem value={form.job_type}>{form.job_type} (other)</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                  {managingJobTypes && (
                    <div className="mt-2 space-y-2 rounded-lg border p-3 bg-muted/30">
                      <div className="flex gap-2">
                        <Input placeholder="New job type" value={newJobType} onChange={(e) => setNewJobType(e.target.value)} className="h-8 text-sm" />
                        <Button type="button" size="sm" variant="outline" onClick={addJobType} className="h-8"><Plus className="h-3 w-3" /></Button>
                      </div>
                      {jobTypes.map(jt => (
                        <div key={jt.id} className="flex items-center gap-2">
                          {editingJobType?.id === jt.id ? (
                            <>
                              <Input value={editJobTypeName} onChange={(e) => setEditJobTypeName(e.target.value)} className="h-7 text-sm flex-1" />
                              <Button type="button" size="sm" variant="outline" className="h-7 px-2" onClick={() => updateJobType(jt.id, editJobTypeName)}>Save</Button>
                              <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={() => setEditingJobType(null)}><X className="h-3 w-3" /></Button>
                            </>
                          ) : (
                            <>
                              <span className="text-sm flex-1">{jt.name}</span>
                              <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={() => { setEditingJobType(jt); setEditJobTypeName(jt.name); }}><Pencil className="h-3 w-3" /></Button>
                              <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={() => deleteJobType(jt.id)}><Trash2 className="h-3 w-3 text-destructive" /></Button>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ),
              status: () => (
                <div key="status">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("status")}</label>
                  <Select value={form.status} onValueChange={(v) => update("status", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(statuses.length ? statuses.map(s => s.name) : ["Pending","In Progress","Completed","Cancelled"]).map((name) => (
                        <SelectItem key={name} value={name}>{name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ),
              price: () => (
                <div key="price">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("price")}{reqOf("price") ? " *" : ""}</label>
                  <Input type="number" step="0.01" required={reqOf("price")} value={form.price} onChange={(e) => {
                    const newPrice = e.target.value;
                    const pct = feePercentFor(form.payment);
                    setForm((prev) => ({
                      ...prev,
                      price: newPrice,
                      cc_fee: pct > 0
                        ? (Math.round((parseFloat(newPrice) || 0) * (pct / 100) * 100) / 100).toString()
                        : prev.cc_fee,
                    }));
                  }} />
                </div>
              ),
              co_parts: () => (
                <div key="co_parts">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("co_parts")}{reqOf("co_parts") ? " *" : ""}</label>
                  <Input type="number" step="0.01" required={reqOf("co_parts")} value={form.co_parts} onChange={(e) => update("co_parts", e.target.value)} />
                </div>
              ),
              office_parts: () => (
                <div key="office_parts">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("office_parts")}{reqOf("office_parts") ? " *" : ""}</label>
                  <Input type="number" step="0.01" required={reqOf("office_parts")} value={form.office_parts} onChange={(e) => update("office_parts", e.target.value)} />
                </div>
              ),
              parts: () => (
                <div key="parts">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("parts")}{reqOf("parts") ? " *" : ""}</label>
                  <Input type="number" step="0.01" required={reqOf("parts")} value={form.parts} onChange={(e) => update("parts", e.target.value)} />
                </div>
              ),
              payment: () => (
                <div key="payment">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("payment")}{reqOf("payment") ? " *" : ""}</label>
                  <Select
                    value={form.payment}
                    onValueChange={(v) => {
                      const pct = feePercentFor(v);
                      const price = parseFloat(form.price) || 0;
                      setForm((prev) => ({
                        ...prev,
                        payment: v,
                        cc_fee: pct > 0
                          ? (Math.round(price * (pct / 100) * 100) / 100).toString()
                          : "0",
                      }));
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={paymentMethods.length ? "Select payment method" : "Add methods in Settings"} />
                    </SelectTrigger>
                    <SelectContent>
                      {paymentMethods.map((m) => (
                        <SelectItem key={m.id} value={m.name}>
                          {m.name}{typeof m.feePercent === "number" && m.feePercent > 0 ? ` (${m.feePercent}% fee)` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ),
              marketer_collected: () => (
                <div key="marketer_collected" className="md:col-span-2">
                  <label className="text-xs font-medium text-muted-foreground">Payment collected by</label>
                  <Select
                    value={form.collected_by}
                    onValueChange={(v) =>
                      setForm((prev) => ({
                        ...prev,
                        collected_by: v as PaymentRecipient,
                        marketer_collected: v === "Marketer",
                      }))
                    }
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {PAYMENT_RECIPIENTS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              ),
              check_no: () => form.payment.toLowerCase().includes("check") ? (
                <div key="check_no" className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="md:col-span-2">
                    <label className="text-xs font-medium text-muted-foreground">{labelOf("check_no")}</label>
                    <Input value={form.check_no} onChange={(e) => update("check_no", e.target.value)} />
                  </div>
                  <CheckPhotoField
                    label="Check photo — front"
                    value={form.check_front_url}
                    onChange={(p) => update("check_front_url", p)}
                    required={!isAdmin}
                  />
                  <CheckPhotoField
                    label="Check photo — back"
                    value={form.check_back_url}
                    onChange={(p) => update("check_back_url", p)}
                    required={!isAdmin}
                  />
                </div>
              ) : null,
              tip: () => (
                <div key="tip">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("tip")}{reqOf("tip") ? " *" : ""}</label>
                  <Input type="number" step="0.01" value={form.tip} onChange={(e) => update("tip", e.target.value)} />
                </div>
              ),
              cost: () => (
                <div key="cost">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("cost")}{reqOf("cost") ? " *" : ""}</label>
                  <Input type="number" step="0.01" value={form.cost} onChange={(e) => update("cost", e.target.value)} />
                </div>
              ),
              cc_fee: () => feePercentFor(form.payment) > 0 ? (
                <div key="cc_fee">
                  <label className="text-xs font-medium text-muted-foreground">
                    {labelOf("cc_fee")} — auto {feePercentFor(form.payment)}%
                  </label>
                  <Input type="number" step="0.01" value={form.cc_fee} onChange={(e) => update("cc_fee", e.target.value)} />
                </div>
              ) : null,
              created_by: () => (
                <div key="created_by">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("created_by")}</label>
                  <Input value={form.created_by} onChange={(e) => update("created_by", e.target.value)} />
                </div>
              ),
              installer: () => {
                const jt = (form.job_type || "").toLowerCase();
                if (!jt.includes("panel") && !jt.includes("door") && !jt.includes("opener")) return null;
                return (
                  <div key="installer">
                    <label className="text-xs font-medium text-muted-foreground">{labelOf("installer")}</label>
                    <Select
                      value={form.installer_id || "__none__"}
                      onValueChange={(id) => {
                        if (id === "__none__") {
                          setForm((prev) => ({ ...prev, installer_id: "", installer_name: "" }));
                          return;
                        }
                        const inst = installers.find((i) => i.id === id);
                        setForm((prev) => ({ ...prev, installer_id: id, installer_name: inst?.name || "" }));
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={installers.length ? "Select installer" : "No installers yet"} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">— None —</SelectItem>
                        {installers.map((i) => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                );
              },
              notes: () => (
                <div key="notes" className="md:col-span-2">
                  <label className="text-xs font-medium text-muted-foreground">{labelOf("notes")}{reqOf("notes") ? " *" : ""}</label>
                  <Input value={form.notes} required={reqOf("notes")} onChange={(e) => update("notes", e.target.value)} />
                </div>
              ),
              paid: () => (
                <div key="paid" className="md:col-span-2 flex items-center gap-3">
                  <Checkbox id="paid-check" checked={form.paid} onCheckedChange={(v) => update("paid", !!v)} />
                  <label htmlFor="paid-check" className="text-sm cursor-pointer">{labelOf("paid")}</label>
                </div>
              ),
            };

            return visible.map((f) => renderers[f.key]?.());
          })()}

          {form.status === SCHEDULED_INSTALL_STATUS && (
            <div className="md:col-span-2 mt-2 pt-3 border-t rounded-lg border bg-muted/30 p-3 space-y-3">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Deposit</div>
              <div className="flex items-center gap-3">
                <Checkbox
                  id="deposit-received"
                  checked={form.deposit_received}
                  onCheckedChange={(v) => setForm((p) => ({ ...p, deposit_received: !!v }))}
                />
                <label htmlFor="deposit-received" className="text-sm cursor-pointer">Paid deposit</label>
              </div>
              {form.deposit_received && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Amount</label>
                    <Input
                      type="number" step="0.01" min="0"
                      value={form.deposit_amount}
                      onChange={(e) => update("deposit_amount", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Date collected</label>
                    <DatePickerField value={form.deposit_date} onChange={(v) => update("deposit_date", v)} />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Payment method</label>
                    <Select
                      value={form.deposit_payment_method || ""}
                      onValueChange={(v) => update("deposit_payment_method", v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={paymentMethods.length ? "Select method" : "Add methods in Settings"} />
                      </SelectTrigger>
                      <SelectContent>
                        {paymentMethods.map((m) => (
                          <SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {form.deposit_payment_method?.toLowerCase().includes("check") && (
                    <div>
                      <label className="text-xs font-medium text-muted-foreground">Check number</label>
                      <Input
                        value={form.deposit_check_no}
                        onChange={(e) => update("deposit_check_no", e.target.value)}
                      />
                    </div>
                  )}
                </div>
              )}
              {isEdit && (job as any)?.id && (
                <JobDocDeposits
                  jobId={(job as any).id}
                  jobDeposit={{
                    deposit_received: form.deposit_received,
                    deposit_amount: Number(form.deposit_amount) || 0,
                    deposit_date: form.deposit_date || null,
                  }}
                />
              )}
              <p className="text-[11px] text-muted-foreground">
                Deposit is tracked separately and is not counted in revenue. Revenue counts only when status is Completed.
              </p>
            </div>
          )}

          {/* ---------------- JOB PHOTOS ---------------- */}
          <div className="md:col-span-2 mt-2 pt-3 border-t rounded-lg border bg-muted/30 p-3 space-y-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Job photos</div>
            <JobPhotosField
              value={Array.isArray(extra.job_photos) ? extra.job_photos : []}
              onChange={(paths) => setExtra((prev) => ({ ...prev, job_photos: paths }))}
            />
          </div>

          {/* ---------------- ADDITIONAL PAYMENTS ---------------- */}

          <div className="md:col-span-2 mt-2 pt-3 border-t rounded-lg border bg-muted/30 p-3 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Additional payments</div>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Record split or partial payments and who received each (Marketer / Office / Tech).
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={addPayment}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Add payment
              </Button>
            </div>

            {payments.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">No additional payments recorded.</p>
            ) : (
              payments.map((p) => {
                const isCheck = (p.method || "").toLowerCase().includes("check");
                return (
                  <div key={p.id} className="rounded-md border bg-background p-3 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                      <div className="md:col-span-3">
                        <label className="text-xs font-medium text-muted-foreground">Amount ($)</label>
                        <Input
                          type="number"
                          step="0.01"
                          value={p.amount === 0 ? "" : String(p.amount)}
                          onChange={(e) => updatePayment(p.id, { amount: parseFloat(e.target.value) || 0 })}
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label className="text-xs font-medium text-muted-foreground">Received by</label>
                        <Select value={p.recipient} onValueChange={(v) => updatePayment(p.id, { recipient: v as JobPayment["recipient"] })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {PAYMENT_RECIPIENTS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="md:col-span-4">
                        <label className="text-xs font-medium text-muted-foreground">Method</label>
                        <Select value={p.method || ""} onValueChange={(v) => updatePayment(p.id, { method: v })}>
                          <SelectTrigger>
                            <SelectValue placeholder={paymentMethods.length ? "Select method" : "Add methods in Settings"} />
                          </SelectTrigger>
                          <SelectContent>
                            {paymentMethods.map((m) => <SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="md:col-span-2 flex justify-end">
                        <Button type="button" variant="ghost" size="icon" className="h-9 w-9" onClick={() => removePayment(p.id)} aria-label="Remove payment">
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>

                    {p.collected_by && <p className="text-xs text-muted-foreground">Collected by {p.collected_by}</p>}
                    {isCheck && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="md:col-span-2">
                          <label className="text-xs font-medium text-muted-foreground">Check #</label>
                          <Input value={p.check_no || ""} onChange={(e) => updatePayment(p.id, { check_no: e.target.value })} />
                        </div>
                        <CheckPhotoField
                          label="Check photo — front"
                          value={p.check_front_url || ""}
                          onChange={(url) => updatePayment(p.id, { check_front_url: url })}
                        />
                        <CheckPhotoField
                          label="Check photo — back"
                          value={p.check_back_url || ""}
                          onChange={(url) => updatePayment(p.id, { check_back_url: url })}
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>





          {canManageClients && !isEdit && (
            <div className="md:col-span-2 mt-2 pt-3 border-t">
              <label className="text-xs font-medium text-muted-foreground mb-2 block">Client</label>
              <RadioGroup
                value={clientMode}
                onValueChange={(v) => {
                  setClientMode(v as "skip" | "link" | "new");
                  if (v !== "link") update("client_id", "");
                }}
                className="flex flex-wrap gap-x-4 gap-y-2"
              >
                <div className="flex items-center gap-1.5">
                  <RadioGroupItem value="skip" id="cm-skip" />
                  <label htmlFor="cm-skip" className="text-sm cursor-pointer">Skip</label>
                </div>
                <div className="flex items-center gap-1.5">
                  <RadioGroupItem value="link" id="cm-link" />
                  <label htmlFor="cm-link" className="text-sm cursor-pointer">Link existing</label>
                </div>
                <div className="flex items-center gap-1.5">
                  <RadioGroupItem value="new" id="cm-new" />
                  <label htmlFor="cm-new" className="text-sm cursor-pointer">Add new</label>
                </div>
              </RadioGroup>
              {clientMode === "link" && (
                <Select
                  value={form.client_id || "__none__"}
                  onValueChange={(id) => {
                    if (id === "__none__") { update("client_id", ""); return; }
                    const c = clients.find((x) => x.id === id);
                    if (!c) return;
                    setForm((prev) => ({
                      ...prev,
                      client_id: id,
                      phone_no: prev.phone_no || c.phone || "",
                      address: prev.address || c.address || "",
                    }));
                  }}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder={clients.length ? "Select existing client" : "No clients yet"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">— Select —</SelectItem>
                    {clients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}{c.phone ? ` · ${c.phone}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {clientMode === "new" && (
                <p className="text-xs text-muted-foreground mt-2">A popup will appear after saving to fill in client details.</p>
              )}
            </div>
          )}
          {isEdit && (job as any)?.id && <JobBillingLink jobId={(job as any).id} />}
          {canManageClients && isEdit && (
            <div className="md:col-span-2 mt-2 pt-3 border-t">
              <label className="text-xs font-medium text-muted-foreground">Linked Client</label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 mt-1">
                <Select
                  value={form.client_id || "__none__"}
                  onValueChange={(id) => {
                    if (id === "__none__") { update("client_id", ""); return; }
                    const c = clients.find((x) => x.id === id);
                    if (!c) return;
                    setForm((prev) => ({ ...prev, client_id: id }));
                  }}
                >
                  <SelectTrigger className="w-full sm:flex-1 min-w-0">

                    <SelectValue placeholder="No client linked" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">— None —</SelectItem>
                    {clients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}{c.phone ? ` · ${c.phone}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSavedJobId((job as any)?.id || null);
                      setNewClientForm({
                        ...newClientDefaults(form.client_id ? "" : customerNameParsed, form.phone_no, form.address),
                      });
                      setShowNewClientPopup(true);
                    }}
                  >
                    + New
                  </Button>
                  {form.client_id && (
                    <a
                      href={`/clients?highlight=${form.client_id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-primary hover:underline whitespace-nowrap"
                    >
                      View
                    </a>
                  )}
                </div>

              </div>
            </div>
          )}

          {customFields.filter(f => f.visibleInForm).length > 0 && (
            <div className="md:col-span-2 mt-2 pt-3 border-t">
              <div className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Custom fields</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
                {customFields.filter(f => f.visibleInForm).map((f) => (
                  <DynamicField
                    key={f.id}
                    field={f}
                    value={extra[f.key]}
                    onChange={(v) => setExtra((prev) => ({ ...prev, [f.key]: v }))}
                  />
                ))}
              </div>
            </div>
          )}
          {(() => {
            const jt = (form.job_type || "").toLowerCase();
            return jt.includes("panel") || jt.includes("door") || jt.includes("opener");
          })() && (
            <div className="md:col-span-2 mt-2 pt-3 border-t">
              <div className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Installations</div>
              <div className="mb-3">
                <Label className="text-xs">Pickup location (Door Center)</Label>
                <Select
                  value={form.pickup_door_center_id || "__none__"}
                  onValueChange={(v) =>
                    setForm((prev) => ({ ...prev, pickup_door_center_id: v === "__none__" ? "" : v }))
                  }
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder={doorCenters.length ? "Select pickup location" : "No locations — add in Settings"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">— None —</SelectItem>
                    {doorCenters.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}{d.address ? ` · ${d.address}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <JobInstallationsEditor value={installations} onChange={setInstallations} />
            </div>
          )}


          <div className="md:col-span-2 flex flex-col-reverse md:flex-row md:justify-end gap-2 mt-2">
            {isEdit && (
              <Button type="button" variant="outline" onClick={() => setSendOpen(true)} className="w-full md:w-auto md:mr-auto">
                <Send className="h-4 w-4 mr-2" /> Send message
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="w-full md:w-auto">Cancel</Button>
            <Button type="submit" disabled={loading} className="w-full md:w-auto">{loading ? "Saving..." : isEdit ? "Save Changes" : "Add Job"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>

    {isEdit && job && (
      <SendMessageDialog job={job} open={sendOpen} onOpenChange={setSendOpen} />
    )}

    {/* Post-submit new client popup */}
    <Dialog open={showNewClientPopup} onOpenChange={(o) => { if (!o) closeClientPopup(); }}>
      <DialogContent aria-describedby={undefined} className="max-w-sm w-[calc(100vw-1rem)] sm:w-[calc(100%-2rem)] max-h-[90vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Save Client Details</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newClientForm.name.trim()) return;
            const clientPayload = {
              name: newClientForm.name.trim(),
              phone: newClientForm.phone.trim() || null,
              email: newClientForm.email.trim() || null,
              address: newClientForm.address.trim() || null,
              notes: newClientForm.notes.trim() || null,
            };
            const { data: ins, error } = await (supabase as any)
              .from("clients")
              .insert(clientPayload)
              .select("id")
              .single();
            if (error) {
              toast.error(error.message.includes("clients_phone_unique")
                ? "A client with this phone already exists."
                : error.message);
              return;
            }
            if (ins?.id && savedJobId) {
              await supabase.from("jobs").update({ client_id: ins.id } as any).eq("id", savedJobId);
            }
            // Refresh local clients list and link in form (for edit mode UI)
            if (ins?.id) {
              setForm((prev) => ({ ...prev, client_id: ins.id }));
              const { data: cs } = await (supabase as any).from("clients").select("id,name,phone,address").order("name");
              setClients((cs as Client[]) || []);
            }
            toast.success("Client saved & linked to job");
            closeClientPopup();
          }}
          className="space-y-3 mt-3"
        >
          <div>
            <label className="text-xs font-medium text-muted-foreground">Name *</label>
            <Input value={newClientForm.name} onChange={(e) => setNewClientForm((p) => ({ ...p, name: e.target.value }))} required maxLength={120} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Phone</label>
            <Input value={newClientForm.phone} onChange={(e) => setNewClientForm((p) => ({ ...p, phone: e.target.value }))} maxLength={40} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Email</label>
            <Input type="email" value={newClientForm.email} onChange={(e) => setNewClientForm((p) => ({ ...p, email: e.target.value }))} maxLength={255} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Address</label>
            <Input value={newClientForm.address} onChange={(e) => setNewClientForm((p) => ({ ...p, address: e.target.value }))} maxLength={300} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Notes</label>
            <Input value={newClientForm.notes} onChange={(e) => setNewClientForm((p) => ({ ...p, notes: e.target.value }))} maxLength={500} />
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button type="button" variant="outline" onClick={closeClientPopup} className="w-full sm:w-auto">Skip</Button>
            <Button type="submit" className="w-full sm:w-auto">Save Client</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>

    {addressPrompt && (
      <AddressReviewDialog
        open
        mode={addressPrompt.mode}
        originalAddress={addressPrompt.originalAddress}
        suggestion={addressPrompt.suggestion}
        onCancel={() => {
          submitIntentRef.current = null;
          setAddressPrompt(null);
        }}
        onKeepOriginal={async () => {
          const pending = submitIntentRef.current;
          setAddressPrompt(null);
          submitIntentRef.current = null;
          await completeSubmit(pending?.overrideAddress);
        }}
        onUseSuggested={addressPrompt.suggestion ? async () => {
          const pending = submitIntentRef.current;
          if (addressPrompt.suggestion) update("address", addressPrompt.suggestion);
          setAddressPrompt(null);
          submitIntentRef.current = null;
          await completeSubmit(addressPrompt.suggestion || pending?.overrideAddress);
        } : undefined}
      />
    )}
  </>
  );
}

// Keep backward-compatible export
export function AddJobDialog({ onJobAdded }: { onJobAdded: () => void }) {
  return <JobDialog onJobSaved={onJobAdded} />;
}
