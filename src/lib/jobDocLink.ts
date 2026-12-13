/**
 * Pure mapping between jobs and estimates/invoices: job → document fields and line items,
 * and document → new-job prefill. No I/O here so it stays testable.
 */

const r2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const clean = (v: string | null | undefined) => (v ?? "").trim();

export interface JobForDoc {
  client_id?: string | null;
  phone_no?: string | null;
  address?: string | null;
  job_date?: string | null;
  notes?: string | null;
  po_number?: string | null;
  company_1?: string | null;
  job_type?: string | null;
  price?: number | string | null;
}

export interface ClientForDoc {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
}

export interface SenderForDoc {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  website: string | null;
}

export interface JobDocFields {
  client_id: string | null;
  client_name: string | null;
  client_email: string | null;
  client_phone: string | null;
  client_address: string | null;
  issue_date: string | null;
  notes: string | null;
  sender: SenderForDoc | null;
}

/** Document header fields taken from a job. The job's own phone and address win over the client record. */
export function jobToDocFields(job: JobForDoc, client: ClientForDoc | null, senders: SenderForDoc[]): JobDocFields {
  const po = clean(job.po_number);
  const notes = [clean(job.notes), po ? `PO #: ${po}` : ""].filter(Boolean).join("\n");
  const company = clean(job.company_1).toLowerCase();
  return {
    client_id: client?.id ?? null,
    client_name: client?.name ?? null,
    client_email: client?.email ?? null,
    client_phone: clean(job.phone_no) || client?.phone || null,
    client_address: clean(job.address) || client?.address || null,
    issue_date: clean(job.job_date).slice(0, 10) || null,
    notes: notes || null,
    sender: (company && senders.find((s) => clean(s.name).toLowerCase() === company)) || null,
  };
}

export interface DraftLine {
  description: string;
  qty: number;
  unit_price: number;
  product_id: string | null;
}

const lineTotal = (l: DraftLine) => num(l.qty) * num(l.unit_price);
const sumLines = (ls: DraftLine[]) => r2(ls.reduce((s, l) => s + lineTotal(l), 0));

/**
 * Makes the lines add up to the job price. The first service line (no product) absorbs the
 * difference; product prices are only scaled when there is no service line, or when the
 * products alone already exceed the job price (the service line then drops to 0).
 */
export function fitToJobPrice(lines: DraftLine[], price: number | string | null | undefined): DraftLine[] {
  const target = r2(num(price));
  if (!(target > 0) || lines.length === 0) return lines;
  let out = lines.map((l) => ({ ...l }));
  const svcIdx = out.findIndex((l) => !l.product_id);
  const svc = out[svcIdx];
  if (svc) {
    const rest = r2(target - (sumLines(out) - lineTotal(svc)));
    out[svcIdx] = { ...svc, qty: 1, unit_price: Math.max(0, rest) };
    if (rest >= 0) return out;
  }
  const current = sumLines(out);
  if (current > 0 && current !== target) {
    const factor = target / current;
    out = out.map((l) => ({ ...l, unit_price: r2(num(l.unit_price) * factor) }));
  }
  const diff = r2(target - sumLines(out));
  if (diff !== 0) {
    const i = out.findIndex((l) => l.qty === 1 && r2(l.unit_price + diff) >= 0);
    const single = out[i];
    if (single) out[i] = { ...single, unit_price: r2(single.unit_price + diff) };
    else out.push({ description: "Price adjustment", qty: 1, unit_price: diff, product_id: null });
  }
  return out;
}

/** The single line used when AI is unavailable: "{job_type}" at the job price. */
export function fallbackLines(job: JobForDoc): DraftLine[] {
  return [{ description: clean(job.job_type) || "Service", qty: 1, unit_price: Math.max(0, r2(num(job.price))), product_id: null }];
}

/**
 * Cleans the AI's suggested lines (unknown products become plain lines, catalog products keep
 * their catalog name and client price), falls back to one service line, then fits the job price.
 */
export function buildJobLines(
  suggested: DraftLine[] | null | undefined,
  job: JobForDoc,
  catalog: { id: string; name: string; unit_price: number }[],
): DraftLine[] {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const lines: DraftLine[] = [];
  for (const s of suggested ?? []) {
    const qty = num(s.qty) > 0 ? num(s.qty) : 1;
    const product = s.product_id ? byId.get(s.product_id) : undefined;
    if (product) {
      lines.push({ description: product.name, qty, unit_price: Math.max(0, num(product.unit_price)), product_id: product.id });
    } else if (clean(s.description)) {
      lines.push({ description: clean(s.description), qty, unit_price: Math.max(0, r2(num(s.unit_price))), product_id: null });
    }
  }
  return fitToJobPrice(lines.length ? lines : fallbackLines(job), job.price);
}

export interface DocForJob {
  client_id: string | null;
  client_phone: string | null;
  client_address: string | null;
  issue_date: string | null;
  total: number;
  notes: string | null;
}

/** Prefill for the new-job form from a saved estimate/invoice (status is left to the form's default). */
export function docToJobPrefill(doc: DocForJob, firstItem: { name?: string | null; description?: string | null } | null) {
  const total = r2(num(doc.total));
  return {
    client_id: doc.client_id ?? "",
    phone_no: clean(doc.client_phone),
    address: clean(doc.client_address),
    job_date: clean(doc.issue_date).slice(0, 10),
    price: total > 0 ? String(total) : "",
    job_type: clean(firstItem?.name) || clean(firstItem?.description),
    notes: clean(doc.notes),
  };
}
