/** Shared mapping for message review and remote submission. */
export function parsedJobDetails(ex: { job_ref?: string; customer_name?: string; notes?: string }) {
  const po_number = (ex.job_ref || "").trim().replace(/^#\s*/, "");
  return {
    po_number,
    show_po_number: !!po_number,
    customerNameParsed: (ex.customer_name || "").trim(),
    notes: ex.notes || "",
  };
}

export function newClientDefaults(customerNameParsed: string, phone: string, address: string) {
  return { name: customerNameParsed.trim(), phone: phone || "", address: address || "", email: "", notes: "" };
}