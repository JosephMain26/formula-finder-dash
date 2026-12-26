import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Link2, Mail, Printer, Copy, Check, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { createShareLink, loadJobDeposit, shareUrl, type BillingDoc } from "@/lib/billing";
import {
  buildEmailText, docEmailVars, EMAIL_TEMPLATE_INFO, resolveTemplate, textToEmailHtml,
  type EmailTemplateKey, type EmailTemplates, type EmailVars,
} from "@/lib/emailTemplates";
import { loadEmailTemplates } from "@/lib/settings";
import { sendAutomationEmail } from "@/lib/automationEmail.functions";
import { suggestEmailPurpose } from "@/lib/emailPurpose.functions";
import { supabase } from "@/integrations/supabase/client";

/** Everything the review step needs to re-render the email when the purpose changes. */
type Review = { templates: EmailTemplates; key: EmailTemplateKey; vars: EmailVars; url: string; usesPurpose: boolean };

interface Props {
  doc: BillingDoc | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onUpdated: () => void;
  onOpenPdf: (doc: BillingDoc) => void;
}

export function ShareDocumentDialog({ doc, open, onOpenChange, onUpdated, onOpenPdf }: Props) {
  const [email, setEmail] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  // Review step: nothing is sent until the user confirms what is shown here.
  const [review, setReview] = useState<Review | null>(null);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [purpose, setPurpose] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const edited = useRef({ subject: false, message: false, purpose: false });
  const ai = useRef({ suggestion: "", itemsSummary: "", run: 0 });

  useEffect(() => {
    if (!open || !doc) return;
    setEmail(doc.client_email || "");
    setLink(doc.share_token ? shareUrl(doc.share_token) : "");
    setCopied(false);
    setReview(null);
    ai.current.run++;
  }, [open, doc]);

  if (!doc) return null;
  const label = doc.kind === "estimate" ? "Estimate" : "Invoice";

  async function ensureLink(): Promise<string> {
    if (link) return link;
    const token = doc!.share_token || (await createShareLink(doc!.id!));
    const url = shareUrl(token);
    setLink(url);
    onUpdated();
    return url;
  }

  async function copyLink() {
    setBusy(true);
    try {
      const url = await ensureLink();
      await navigator.clipboard.writeText(url).catch(() => {});
      setCopied(true);
      toast.success("Secure link copied");
    } catch (e: any) {
      toast.error(e?.message || "Failed to create link");
    } finally {
      setBusy(false);
    }
  }

  /** Re-renders subject and message for a new purpose, without discarding hand edits. */
  function applyPurpose(next: string, r: Review, prev: string) {
    setPurpose(next);
    const built = buildEmailText(r.templates, r.key, { ...r.vars, purpose: next.trim() });
    if (!edited.current.subject) setSubject(built.subject);
    if (!edited.current.message) setMessage(built.text);
    else if (prev.trim() && next.trim()) setMessage((m) => m.split(prev.trim()).join(next.trim()));
  }

  /** "Send" opens the review step; the email goes out only from "Send email". */
  async function startReview() {
    const to = email.trim();
    if (!to || !to.includes("@")) { toast.error("Enter a valid email address."); return; }
    setBusy(true);
    try {
      const url = await ensureLink();
      const [templates, job] = await Promise.all([
        loadEmailTemplates().catch(() => ({})),
        doc!.job_id ? loadJobDeposit(doc!.job_id).catch(() => null) : null,
      ]);
      const key: EmailTemplateKey = doc!.kind === "estimate" ? "estimate_client" : "invoice_client";
      const t = resolveTemplate(templates, key);
      const r: Review = {
        templates, key, url, vars: docEmailVars(doc!, url, job),
        usesPurpose: t.body.includes("{purpose}") || t.subject.includes("{purpose}"),
      };
      edited.current = { subject: false, message: false, purpose: false };
      const run = ++ai.current.run;
      ai.current.suggestion = "";
      ai.current.itemsSummary = "";
      setReview(r);
      applyPurpose("", r, "");
      if (r.usesPurpose && doc!.id) {
        setSuggesting(true);
        suggestEmailPurpose({ data: { docId: doc!.id } })
          .then((res) => {
            if (ai.current.run !== run) return;
            ai.current.suggestion = res.purpose;
            ai.current.itemsSummary = res.itemsSummary;
            if (res.purpose && !edited.current.purpose) applyPurpose(res.purpose, r, "");
          })
          .catch(() => {})
          .finally(() => { if (ai.current.run === run) setSuggesting(false); });
      } else setSuggesting(false);
    } catch (e: any) {
      toast.error(e?.message || "Failed to prepare the email");
    } finally {
      setBusy(false);
    }
  }

  async function sendEmail() {
    if (!review) return;
    const to = email.trim();
    if (!to || !to.includes("@")) { toast.error("Enter a valid email address."); return; }
    const subj = subject.replace(/\s+/g, " ").trim().slice(0, 300);
    if (!subj) { toast.error("Enter a subject."); return; }
    if (!message.trim()) { toast.error("Enter a message."); return; }
    setBusy(true);
    try {
      const html = textToEmailHtml(message, review.url, EMAIL_TEMPLATE_INFO[review.key].linkLabel);
      await sendAutomationEmail({ data: { to, subject: subj, html } });
      // Remember the wording so later suggestions match it (never blocks the send).
      const finalPurpose = purpose.trim();
      if (review.usesPurpose && finalPurpose && doc!.id) {
        const { error } = await supabase.from("email_purpose_examples").insert({
          doc_id: doc!.id, ai_suggestion: ai.current.suggestion, final_purpose: finalPurpose, items_summary: ai.current.itemsSummary,
        });
        if (error) console.error("Could not save the purpose example", error.message);
      }
      toast.success(`${label} emailed to ${to}`);
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message || "Failed to send email");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={review ? "max-w-lg" : "max-w-md"}>
        <DialogHeader>
          <DialogTitle>{review ? `Review email — ${label} ${doc.doc_number}` : `Share ${label} ${doc.doc_number}`}</DialogTitle>
        </DialogHeader>
        {review ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="share-purpose" className="flex items-center gap-1 text-xs">
                Purpose
                {suggesting && <span className="flex items-center gap-1 font-normal text-muted-foreground"><Sparkles className="h-3 w-3" /> Suggesting…</span>}
              </Label>
              <Input
                id="share-purpose" value={purpose} maxLength={200}
                placeholder="e.g. replacing the broken torsion spring on your garage door"
                onChange={(e) => { edited.current.purpose = true; applyPurpose(e.target.value, review, purpose); }}
              />
              {!review.usesPurpose && (
                <p className="text-xs text-muted-foreground">
                  This email template has no {"{purpose}"} placeholder, so the purpose is not used. Add it in Settings → Estimate & Invoice Templates.
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="share-to" className="text-xs">To</Label>
              <Input id="share-to" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="share-subject" className="text-xs">Subject</Label>
              <Input
                id="share-subject" value={subject} maxLength={300}
                onChange={(e) => { edited.current.subject = true; setSubject(e.target.value); }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="share-message" className="text-xs">Message</Label>
              <Textarea
                id="share-message" rows={10} value={message} maxLength={6000}
                onChange={(e) => { edited.current.message = true; setMessage(e.target.value); }}
              />
              <p className="text-xs text-muted-foreground">
                The link on its own line is sent as a "{EMAIL_TEMPLATE_INFO[review.key].linkLabel}" button.
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 border-t pt-3">
              <Button type="button" variant="outline" onClick={() => { ai.current.run++; setReview(null); }} disabled={busy}>
                <ArrowLeft className="h-4 w-4 mr-1" /> Back
              </Button>
              <Button type="button" onClick={sendEmail} disabled={busy}>
                <Mail className="h-4 w-4 mr-1" /> {busy ? "Sending…" : "Send email"}
              </Button>
            </div>
          </div>
        ) : (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Secure client link</Label>
            <p className="text-xs text-muted-foreground">
              Shows only this {label.toLowerCase()} — nothing else from your account.
              {doc.kind === "estimate" ? " Includes the Approve & sign form." : ""}
            </p>
            <div className="flex gap-2">
              <Input readOnly value={link || "Click Copy link to generate…"} className="text-xs" />
              <Button type="button" variant="outline" onClick={copyLink} disabled={busy}>
                {copied ? <Check className="h-4 w-4 mr-1" /> : link ? <Copy className="h-4 w-4 mr-1" /> : <Link2 className="h-4 w-4 mr-1" />}
                {copied ? "Copied" : "Copy link"}
              </Button>
            </div>
          </div>

          <div className="space-y-1.5 border-t pt-3">
            <Label className="text-xs">Send via email</Label>
            <div className="flex gap-2">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="client@example.com" />
              <Button type="button" onClick={startReview} disabled={busy}>
                <Mail className="h-4 w-4 mr-1" /> Send
              </Button>
            </div>
          </div>

          <div className="border-t pt-3 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Need a printable copy?</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onOpenPdf(doc);
              }}
            >
              <Printer className="h-3.5 w-3.5 mr-1" /> View / Download PDF
            </Button>
          </div>
        </div>
        )}
      </DialogContent>
    </Dialog>
  );
}