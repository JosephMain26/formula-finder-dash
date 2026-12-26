/**
 * Editable estimate/invoice email templates. Pure: shared by Settings (editor + preview),
 * the Share window (client emails) and the approval notice sent from the server.
 */
import { depositSummary, type DepositDocFields, type JobDeposit } from "@/lib/deposit";

export const EMAIL_TEMPLATES_KEY = "email_templates";

export const EMAIL_LOGO_URL = "https://platform.jobztrack.com/logo-horizontal.png";

/** Shared light email header; safe to apply again when a built template is queued. */
export function withEmailLogo(html: string): string {
  if (html.includes('data-jobz-email-logo="true"')) return html;
  const header = `<table role="presentation" data-jobz-email-logo="true" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="background:#ffffff"><tr><td align="center" style="padding:24px 20px;background:#ffffff"><img src="${EMAIL_LOGO_URL}" width="180" alt="Jobz Track" style="display:block;width:180px;max-width:100%;height:auto;margin:0 auto;border:0" /></td></tr></table>`;
  // Keep complete HTML documents intact as well as the usual body fragments.
  if (/<body\b[^>]*>/i.test(html)) return html.replace(/<body\b[^>]*>/i, (body) => body + header);
  return header + html;
}

export type EmailTemplateKey = "estimate_client" | "invoice_client" | "estimate_approved_client" | "estimate_approved_me";

export type EmailTemplate = { subject: string; body: string };
export type EmailTemplates = Partial<Record<EmailTemplateKey, Partial<EmailTemplate>>>;

export const EMAIL_PLACEHOLDERS = [
  "client_name", "doc_type", "doc_number", "total", "deposit_due", "balance_due",
  "due_date", "link", "sender_company", "my_company_phone",
] as const;

/** Extra placeholders that only make sense in the approval notice. */
export const APPROVAL_PLACEHOLDERS = ["signer_name", "signed_at"] as const;

/** What the estimate/invoice is for, in the owner's words; only in the emails that send a document to the client. */
export const PURPOSE_PLACEHOLDER = "purpose";

export type EmailVars = Partial<Record<(typeof EMAIL_PLACEHOLDERS)[number] | (typeof APPROVAL_PLACEHOLDERS)[number] | typeof PURPOSE_PLACEHOLDER, string>>;

export const EMAIL_TEMPLATE_INFO: Record<EmailTemplateKey, { label: string; side: "client" | "me"; linkLabel: string }> = {
  estimate_client: { label: "Estimate sent to client", side: "client", linkLabel: "Review & approve estimate" },
  invoice_client: { label: "Invoice sent to client", side: "client", linkLabel: "View invoice" },
  estimate_approved_client: { label: "Estimate approved — client thank you", side: "client", linkLabel: "View your approved estimate" },
  estimate_approved_me: { label: "Estimate approved — notify me", side: "me", linkLabel: "View estimate" },
};

/** Today's built-in wording, used whenever a template field is left empty. */
export const DEFAULT_EMAIL_TEMPLATES: Record<EmailTemplateKey, EmailTemplate> = {
  estimate_client: {
    subject: "Estimate {doc_number} for your approval",
    body: "Hi {client_name},\n\nYour estimate {doc_number} for {total} is ready.\nThis estimate is for {purpose}.\n\n{link}",
  },
  invoice_client: {
    subject: "Invoice {doc_number}",
    body: "Hi {client_name},\n\nYour invoice {doc_number} for {total} is ready.\n\n{link}",
  },
  estimate_approved_client: {
    subject: "Thank you — estimate {doc_number} approved",
    body:
      "Hi {client_name},\n\nThank you for approving estimate {doc_number} for {total}.\n\n" +
      "Next steps: we will be in touch shortly to schedule the work.\n\n{link}\n\nThank you,\n{sender_company}",
  },
  estimate_approved_me: {
    subject: "Estimate {doc_number} approved by {signer_name}",
    body:
      "Estimate Approved\n\n{signer_name} has signed and approved estimate {doc_number}.\n\n" +
      "Client: {client_name}\nTotal: {total}\nSigned at: {signed_at}\n\n" +
      "Open Estimates & Invoices in your dashboard to view the signature or convert it to an invoice.",
  },
};

export function placeholdersFor(key: EmailTemplateKey): string[] {
  if (key === "estimate_approved_me" || key === "estimate_approved_client") return [...EMAIL_PLACEHOLDERS, ...APPROVAL_PLACEHOLDERS];
  return [...EMAIL_PLACEHOLDERS, PURPOSE_PLACEHOLDER];
}

/** Stored template with every empty field replaced by the built-in text. */
export function resolveTemplate(stored: EmailTemplates | null | undefined, key: EmailTemplateKey): EmailTemplate {
  const s = stored?.[key];
  const d = DEFAULT_EMAIL_TEMPLATES[key];
  return {
    subject: typeof s?.subject === "string" && s.subject.trim() ? s.subject : d.subject,
    body: typeof s?.body === "string" && s.body.trim() ? s.body : d.body,
  };
}

const PLACEHOLDER_RE = /\{([a-z_]+)\}/g;

/** Replaces {name} placeholders; unknown names are left as typed, missing values become "". */
export function fillPlaceholders(text: string, vars: EmailVars, known: readonly string[] = [...EMAIL_PLACEHOLDERS, ...APPROVAL_PLACEHOLDERS, PURPOSE_PLACEHOLDER]): string {
  return text.replace(PLACEHOLDER_RE, (whole, name: string) =>
    known.includes(name) ? ((vars as Record<string, string | undefined>)[name] ?? "") : whole,
  );
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function safeUrl(url: string | undefined): string {
  const u = (url || "").trim();
  return /^https?:\/\//i.test(u) ? u : "";
}

/** With no purpose given, lines that mention {purpose} are left out instead of ending in a blank. */
function dropEmptyPurpose(body: string, vars: EmailVars): string {
  if ((vars.purpose || "").trim() || !body.includes("{purpose}")) return body;
  return body
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => !line.includes("{purpose}"))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

/** Paragraphs → email HTML. `token` marks the link: alone on a line it becomes a button, inside a sentence a normal link. */
function renderParagraphs(body: string, link: string | undefined, linkLabel: string, token: string, fill: (part: string) => string): string {
  const url = safeUrl(link);
  const inlineLink = url ? `<a href="${esc(url)}" style="color:#111827">${esc(url)}</a>` : "";
  const paragraphs = body.replace(/\r\n?/g, "\n").trim().split(/\n{2,}/);
  const html = paragraphs
    .map((p) => {
      if (token && p.trim() === token) {
        if (!url) return "";
        return (
          `<p style="margin:20px 0"><a href="${esc(url)}" style="display:inline-block;padding:10px 18px;background:#111827;color:#ffffff;text-decoration:none;border-radius:6px">${esc(linkLabel)}</a></p>` +
          `<p style="font-size:12px;color:#6b7280">Or copy this link: ${esc(url)}</p>`
        );
      }
      const lines = p.split("\n").map((line) =>
        (token ? line.split(token) : [line]).map((part) => esc(fill(part))).join(inlineLink),
      );
      return `<p style="margin:0 0 12px">${lines.join("<br>")}</p>`;
    })
    .join("");
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:20px;background:#ffffff;color:#111827">${html}</div>`;
}

/**
 * Plain text with line breaks → simple email HTML. Everything typed or filled in is escaped.
 * A line holding only {link} becomes a button; {link} inside a sentence becomes a normal link.
 */
export function renderEmailBody(body: string, vars: EmailVars, linkLabel = "Open"): string {
  return renderParagraphs(dropEmptyPurpose(body, vars), vars.link, linkLabel, "{link}", (part) => fillPlaceholders(part, vars));
}

/** The same template as the plain text shown for review before sending: every placeholder filled, the link as its address. */
export function renderEmailText(body: string, vars: EmailVars): string {
  const withLink = { ...vars, link: safeUrl(vars.link) };
  return fillPlaceholders(dropEmptyPurpose(body, vars), withLink)
    .replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Subject + plain-text message for the review step. */
export function buildEmailText(stored: EmailTemplates | null | undefined, key: EmailTemplateKey, vars: EmailVars): { subject: string; text: string } {
  const t = resolveTemplate(stored, key);
  const subject = fillPlaceholders(t.subject, vars).replace(/\s+/g, " ").trim().slice(0, 300);
  return { subject: subject || fillPlaceholders(DEFAULT_EMAIL_TEMPLATES[key].subject, vars), text: renderEmailText(t.body, vars) };
}

/**
 * Reviewed (possibly hand-edited) plain text → the email HTML that is sent. Nothing is filled in:
 * the text is escaped as typed, and the document's link address becomes the button / link again.
 */
export function textToEmailHtml(text: string, link: string | undefined, linkLabel = "Open"): string {
  return withEmailLogo(renderParagraphs(text, link, linkLabel, safeUrl(link), (part) => part));
}

/** Subject + HTML for one template, falling back to the built-in text for empty fields. */
export function buildEmail(stored: EmailTemplates | null | undefined, key: EmailTemplateKey, vars: EmailVars): { subject: string; html: string } {
  const t = resolveTemplate(stored, key);
  const subject = fillPlaceholders(t.subject, vars).replace(/\s+/g, " ").trim().slice(0, 300);
  return { subject: subject || fillPlaceholders(DEFAULT_EMAIL_TEMPLATES[key].subject, vars), html: withEmailLogo(renderEmailBody(t.body, vars, EMAIL_TEMPLATE_INFO[key].linkLabel)) };
}

const money = (n: number) =>
  `$${(Number.isFinite(n) ? n : 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function prettyDate(value: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || "");
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export interface TemplateDoc extends DepositDocFields {
  kind: string;
  doc_number: string | null;
  client_name: string | null;
  total: number;
  due_date: string | null;
  sender_name: string | null;
  sender_phone: string | null;
}

/** Placeholder values for a document, using the same deposit numbers the document shows. */
export function docEmailVars(doc: TemplateDoc, link: string, job?: JobDeposit | null): EmailVars {
  const total = Number(doc.total) || 0;
  const dep = depositSummary(doc, total, job);
  const balance = dep.show ? dep.balance : Math.max(0, Math.round((total - (Number(doc.amount_paid) || 0)) * 100) / 100);
  return {
    client_name: (doc.client_name || "").trim() || "there",
    doc_type: doc.kind === "estimate" ? "Estimate" : "Invoice",
    doc_number: doc.doc_number || "",
    total: money(total),
    deposit_due: money(doc.deposit_enabled ? dep.due : 0),
    balance_due: money(balance),
    due_date: prettyDate(doc.due_date),
    link,
    sender_company: (doc.sender_name || "").trim(),
    my_company_phone: (doc.sender_phone || "").trim(),
  };
}

export const SAMPLE_EMAIL_VARS: EmailVars = {
  client_name: "John Smith",
  doc_type: "Estimate",
  doc_number: "EST-1042",
  total: "$1,250.00",
  deposit_due: "$625.00",
  balance_due: "$625.00",
  due_date: "Jan 15, 2027",
  link: "https://example.com/sign/sample-link",
  sender_company: "Your Company",
  my_company_phone: "(555) 123-4567",
  signer_name: "John Smith",
  signed_at: "1/5/2027, 2:30:00 PM",
  purpose: "replacing the broken torsion spring on your garage door",
};

/** What to store: fields equal to the built-in text are saved empty so later default changes still apply. */
export function templatesToStore(edited: Record<EmailTemplateKey, EmailTemplate>): EmailTemplates {
  const out: EmailTemplates = {};
  for (const key of Object.keys(DEFAULT_EMAIL_TEMPLATES) as EmailTemplateKey[]) {
    const d = DEFAULT_EMAIL_TEMPLATES[key];
    const e = edited[key];
    out[key] = {
      subject: e.subject.trim() === d.subject ? "" : e.subject.trim(),
      body: e.body.trim() === d.body ? "" : e.body.trim(),
    };
  }
  return out;
}
