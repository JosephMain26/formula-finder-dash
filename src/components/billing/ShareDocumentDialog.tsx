import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link2, Mail, Printer, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { createShareLink, money, shareUrl, type BillingDoc } from "@/lib/billing";
import { sendAutomationEmail } from "@/lib/automationEmail.functions";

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

  useEffect(() => {
    if (!open || !doc) return;
    setEmail(doc.client_email || "");
    setLink(doc.share_token ? shareUrl(doc.share_token) : "");
    setCopied(false);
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

  async function sendEmail() {
    const to = email.trim();
    if (!to || !to.includes("@")) { toast.error("Enter a valid email address."); return; }
    setBusy(true);
    try {
      const url = await ensureLink();
      const ctaText = doc!.kind === "estimate" ? "Review &amp; approve estimate" : "View invoice";
      await sendAutomationEmail({
        data: {
          to,
          subject: `${label} ${doc!.doc_number}${doc!.kind === "estimate" ? " for your approval" : ""}`,
          html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:20px;background:#ffffff;color:#111827">
            <p>Hi ${doc!.client_name || "there"},</p>
            <p>Your ${label.toLowerCase()} <strong>${doc!.doc_number}</strong> for <strong>${money(doc!.total)}</strong> is ready.</p>
            <p style="margin:20px 0"><a href="${url}" style="display:inline-block;padding:10px 18px;background:#111827;color:#ffffff;text-decoration:none;border-radius:6px">${ctaText}</a></p>
            <p style="font-size:12px;color:#6b7280">Or copy this link: ${url}</p>
          </div>`,
        },
      });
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
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Share {label} {doc.doc_number}</DialogTitle>
        </DialogHeader>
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
              <Button type="button" onClick={sendEmail} disabled={busy}>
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
      </DialogContent>
    </Dialog>
  );
}