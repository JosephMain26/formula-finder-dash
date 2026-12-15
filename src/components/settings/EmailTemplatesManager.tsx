import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import {
  buildEmail, DEFAULT_EMAIL_TEMPLATES, EMAIL_TEMPLATE_INFO, placeholdersFor, resolveTemplate, SAMPLE_EMAIL_VARS,
  templatesToStore, type EmailTemplate, type EmailTemplateKey,
} from "@/lib/emailTemplates";
import { loadEmailTemplates, saveEmailTemplates } from "@/lib/settings";

const KEYS = Object.keys(DEFAULT_EMAIL_TEMPLATES) as EmailTemplateKey[];
type Field = "subject" | "body";

/** Subject + body of the emails sent with estimates and invoices, with placeholders and a live preview. */
export function EmailTemplatesManager() {
  const [templates, setTemplates] = useState<Record<EmailTemplateKey, EmailTemplate>>(DEFAULT_EMAIL_TEMPLATES);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadEmailTemplates()
      .then((stored) => {
        const next = { ...DEFAULT_EMAIL_TEMPLATES };
        for (const k of KEYS) next[k] = resolveTemplate(stored, k);
        setTemplates(next);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function save() {
    setSaving(true);
    try {
      await saveEmailTemplates(templatesToStore(templates));
      toast.success("Email templates saved");
    } catch (e: any) {
      toast.error(e?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  const section = (side: "client" | "me") => KEYS.filter((k) => EMAIL_TEMPLATE_INFO[k].side === side);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span>Email templates</span>
          <Button size="sm" onClick={save} disabled={saving || loading}>
            {saving ? "Saving…" : "Save all"}
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <p className="text-sm text-muted-foreground">
          The emails sent with estimates and invoices. Tap a placeholder to insert it where you are typing; it is
          replaced with the document's details when the email is sent. An empty field uses the built-in text.
        </p>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          (["client", "me"] as const).map((side) => (
            <div key={side} className="space-y-3">
              <Label className="text-sm font-medium">{side === "client" ? "Sent to the client" : "Sent to me"}</Label>
              {section(side).map((k) => (
                <TemplateEditor
                  key={k}
                  templateKey={k}
                  value={templates[k]}
                  onChange={(t) => setTemplates((prev) => ({ ...prev, [k]: t }))}
                />
              ))}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function TemplateEditor({
  templateKey, value, onChange,
}: { templateKey: EmailTemplateKey; value: EmailTemplate; onChange: (t: EmailTemplate) => void }) {
  const info = EMAIL_TEMPLATE_INFO[templateKey];
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [active, setActive] = useState<Field>("body");

  function insert(name: string) {
    const el = active === "subject" ? subjectRef.current : bodyRef.current;
    const text = value[active];
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const token = `{${name}}`;
    onChange({ ...value, [active]: text.slice(0, start) + token + text.slice(end) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  const sample = {
    ...SAMPLE_EMAIL_VARS,
    doc_type: templateKey === "invoice_client" ? "Invoice" : "Estimate",
    doc_number: templateKey === "invoice_client" ? "INV-1042" : "EST-1042",
  };
  const preview = buildEmail({ [templateKey]: value }, templateKey, sample);
  const isDefault =
    value.subject === DEFAULT_EMAIL_TEMPLATES[templateKey].subject && value.body === DEFAULT_EMAIL_TEMPLATES[templateKey].body;

  return (
    <div className="rounded-md border p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 text-sm font-medium">{info.label}</span>
        <Button
          type="button" variant="ghost" size="sm" className="shrink-0" disabled={isDefault}
          onClick={() => onChange({ ...DEFAULT_EMAIL_TEMPLATES[templateKey] })}
        >
          <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reset to default
        </Button>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <div>
            <Label className="text-[11px] text-muted-foreground">Subject</Label>
            <Input
              ref={subjectRef} value={value.subject} maxLength={200}
              placeholder={DEFAULT_EMAIL_TEMPLATES[templateKey].subject}
              onFocus={() => setActive("subject")}
              onChange={(e) => onChange({ ...value, subject: e.target.value })}
            />
          </div>
          <div>
            <Label className="text-[11px] text-muted-foreground">Body</Label>
            <Textarea
              ref={bodyRef} rows={8} value={value.body} maxLength={4000}
              placeholder={DEFAULT_EMAIL_TEMPLATES[templateKey].body}
              onFocus={() => setActive("body")}
              onChange={(e) => onChange({ ...value, body: e.target.value })}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {placeholdersFor(templateKey).map((name) => (
              <button
                key={name} type="button" onClick={() => insert(name)}
                className="rounded-full border bg-muted px-2.5 py-1 text-xs font-mono hover:bg-accent"
              >
                {`{${name}}`}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {"{link}"} on its own line becomes a "{info.linkLabel}" button.
          </p>
        </div>
        <div className="min-w-0">
          <Label className="text-[11px] text-muted-foreground">Preview with sample data</Label>
          <div className="mt-1 overflow-hidden rounded-md border bg-white">
            <div className="border-b px-3 py-2 text-sm text-black">
              <span className="text-neutral-500">Subject: </span>
              <span className="break-words font-medium">{preview.subject}</span>
            </div>
            {/* Built by renderEmailBody, which escapes everything typed or filled in. */}
            <div className="break-words text-sm" dangerouslySetInnerHTML={{ __html: preview.html }} />
          </div>
        </div>
      </div>
    </div>
  );
}
