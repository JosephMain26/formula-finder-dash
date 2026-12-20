import { useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { money } from "@/lib/reportSpec";
import { ChevronDown, ExternalLink, Mail, Phone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { doubleTap, openRowEditor, DOUBLE_TAP_ROW } from "@/lib/doubleTap";

export type MobileContactDetail = {
  label: string;
  value: string;
};

export type MobileContactCardItem = {
  id: string;
  name: string;
  secondary?: string;
  email?: string | null;
  phone?: string | null;
  tags?: string[];
  payLabel?: string;
  balance?: number;
  balanceKind?: "marketer" | "technician";
  w9Path: string | null;
  details: MobileContactDetail[];
  edit: ReactNode;
  uploadW9: ReactNode;
  onDelete: () => void;
};

function Balance({ value, kind }: { value: number; kind: "marketer" | "technician" }) {
  const color = kind === "technician"
    ? value > 0 ? "text-destructive" : value < 0 ? "text-success" : "text-muted-foreground"
    : value < 0 ? "text-destructive" : "text-foreground";
  return (
    <div className="mt-2 flex items-baseline justify-between gap-2 border-t pt-2 text-xs">
      <span className="text-muted-foreground">Current balance · all dates</span>
      <span className={cn("font-semibold", color)}>{money(kind === "technician" ? Math.abs(value) : value)}</span>
    </div>
  );
}

function W9ViewButton({ path }: { path: string }) {
  const [opening, setOpening] = useState(false);

  async function openW9() {
    setOpening(true);
    try {
      const { data, error } = await supabase.storage.from("w9-forms").createSignedUrl(path, 300);
      if (error || !data?.signedUrl) {
        toast.error(error?.message || "Could not open W-9.");
        return;
      }
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } finally {
      setOpening(false);
    }
  }

  return (
    <Button type="button" variant="outline" className="min-h-11 flex-1" onClick={openW9} disabled={opening}>
      <ExternalLink className="h-4 w-4" /> {opening ? "Opening…" : "View W-9"}
    </Button>
  );
}

export function MobileContactCards({ items }: { items: MobileContactCardItem[] }) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="space-y-3 lg:hidden">
      {items.map((item) => {
        const open = openId === item.id;
        return (
          <section key={item.id} {...doubleTap(openRowEditor)} className={cn(DOUBLE_TAP_ROW, "overflow-hidden rounded-lg border bg-card")}>
            <button
              type="button"
              data-double-tap-ok
              className="min-h-11 w-full px-4 py-3 text-left"
              onClick={() => setOpenId(open ? null : item.id)}
              aria-expanded={open}
              aria-controls={`contact-details-${item.id}`}
            >
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="min-w-0 break-words font-bold">{item.name}</span>
                    <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
                  </div>
                  {item.secondary && <p className="mt-0.5 break-words text-sm text-muted-foreground">{item.secondary}</p>}
                  {!!item.tags?.length && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {item.tags.map((tag) => <Badge key={tag} variant="secondary" className="text-[11px]">{tag}</Badge>)}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  {item.payLabel && <Badge variant="outline" className="text-primary">{item.payLabel}</Badge>}
                  <Badge
                    variant="outline"
                    className={item.w9Path
                      ? "border-success/30 bg-success/10 text-success"
                      : "text-muted-foreground"}
                  >
                    {item.w9Path ? "W-9 ✓" : "No W-9"}
                  </Badge>
                </div>
              </div>
              {item.balance !== undefined && item.balanceKind && <Balance value={item.balance} kind={item.balanceKind} />}
            </button>

            {/* Always mounted (hidden when closed) so a double-tap can reach the Edit button. */}
            {(
              <div id={`contact-details-${item.id}`} className={cn("space-y-3 border-t bg-muted/20 px-4 py-4", !open && "hidden")}>
                <div className="space-y-2 text-sm">
                  {item.email && (
                    <a href={`mailto:${item.email}`} className="flex min-h-11 items-center gap-2 break-all text-primary">
                      <Mail className="h-4 w-4 shrink-0" /> {item.email}
                    </a>
                  )}
                  {item.phone && (
                    <a href={`tel:${item.phone}`} className="flex min-h-11 items-center gap-2 break-all text-primary">
                      <Phone className="h-4 w-4 shrink-0" /> {item.phone}
                    </a>
                  )}
                  {item.details.map((detail) => (
                    <div key={detail.label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-3 py-1">
                      <span className="text-muted-foreground">{detail.label}</span>
                      <span className="break-words text-right">{detail.value || "—"}</span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 border-t pt-3">
                  {item.w9Path ? <W9ViewButton path={item.w9Path} /> : item.uploadW9}
                  {item.edit}
                  <Button type="button" variant="outline" className="min-h-11 flex-1 text-destructive" onClick={item.onDelete}>
                    <Trash2 className="h-4 w-4" /> Delete
                  </Button>
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
