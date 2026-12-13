import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Sparkles, Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { parseBillingPrompt, type ParsedBillingDraft } from "@/lib/billingAi.functions";
import { findMatchingProduct, type Product } from "@/lib/products";
import { makeId, money, type BillingItem, type DiscountRule, type DocKind, type SenderProfile } from "@/lib/billing";

export type SmartDraftResult = {
  kind: DocKind;
  client_id: string | null;
  client_name: string | null;
  client_email: string | null;
  client_phone: string | null;
  client_address: string | null;
  notes: string | null;
  tax_rate: number;
  discounts: DiscountRule[];
  items: BillingItem[];
  /** Line items that were NOT picked from saved products (offered to save after creation). */
  unsavedItems: { name: string; description: string; unit_price: number }[];
  /** Set when the draft was filled from a job (see JobBillingLink). */
  fromJob?: boolean;
  issue_date?: string | null;
  sender?: SenderProfile | null;
};

type ClientRef = { id: string; name: string; email: string | null; phone: string | null; address: string | null };

type PendingMatch = {
  index: number;
  requestedName: string;
  requestedPrice: number;
  qty: number;
  product: Product;
  choice: "saved" | "new";
};

interface Props {
  products: Product[];
  clients: ClientRef[];
  onDraftReady: (draft: SmartDraftResult) => void;
}

export function SmartCreateBox({ products, clients, onDraftReady }: Props) {
  const runParse = useServerFn(parseBillingPrompt);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<ParsedBillingDraft | null>(null);
  const [matches, setMatches] = useState<PendingMatch[]>([]);

  function finalize(draft: ParsedBillingDraft, resolvedMatches: PendingMatch[]) {
    const byIdx = new Map(resolvedMatches.map((m) => [m.index, m]));
    const unsavedItems: { name: string; description: string; unit_price: number }[] = [];
    const items: BillingItem[] = draft.items.map((it, idx) => {
      const m = byIdx.get(idx);
      if (m && m.choice === "saved") {
        return {
          name: m.product.name,
          description: it.description || m.product.description || "",
          qty: it.qty || 1,
          unit_price: it.unit_price > 0 ? it.unit_price : Number(m.product.unit_price) || 0,
          photo_path: m.product.photo_path || null,
          discount_type: "none",
          discount_value: 0,
          sort_order: idx,
        };
      }
      unsavedItems.push({ name: (it.name || it.description).trim(), description: it.description, unit_price: it.unit_price || 0 });
      return {
        name: it.name,
        description: it.description,
        qty: it.qty || 1,
        unit_price: it.unit_price || 0,
        discount_type: "none",
        discount_value: 0,
        sort_order: idx,
      };
    });

    onDraftReady({
      kind: draft.kind,
      client_id: draft.client_id,
      client_name: draft.client_name,
      client_email: draft.client_email,
      client_phone: draft.client_phone,
      client_address: draft.client_address,
      notes: draft.notes,
      tax_rate: draft.tax_rate ?? 0,
      discounts: (draft.discounts || []).map((d) => ({ id: makeId(), label: d.label, type: d.type, value: d.value })),
      items,
      unsavedItems,
    });
    setPendingDraft(null);
    setMatches([]);
    setPrompt("");
  }

  async function handleGenerate() {
    const text = prompt.trim();
    if (text.length < 3) { toast.error("Describe the estimate or invoice you want to create."); return; }
    setBusy(true);
    try {
      const res = await runParse({
        data: {
          prompt: text,
          products: products.filter((p) => p.active).map((p) => ({
            id: p.id, name: p.name, sku: p.sku, unit_price: Number(p.unit_price) || 0, unit: p.unit,
          })),
          clients: clients.map((c) => ({
            id: c.id, name: c.name, email: c.email, phone: c.phone, address: c.address,
          })),
        },
      });
      const draft = res.draft;
      // Find matches from AI suggestion or fallback fuzzy matcher
      const found: PendingMatch[] = [];
      draft.items.forEach((it, idx) => {
        const prod =
          (it.matched_product_id ? products.find((p) => p.id === it.matched_product_id) : null) ||
          findMatchingProduct(it.name || it.description, products);
        if (prod) {
          found.push({
            index: idx,
            requestedName: it.name || it.description,
            requestedPrice: it.unit_price,
            qty: it.qty || 1,
            product: prod,
            choice: "saved",
          });
        }
      });

      if (found.length > 0) {
        setPendingDraft(draft);
        setMatches(found);
      } else {
        finalize(draft, []);
      }
    } catch (e: any) {
      toast.error(e?.message || "Could not build draft");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="border-primary/20 bg-card">
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <Textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); handleGenerate(); }
            }}
            placeholder='Tell me what to create — e.g. "Estimate for John Smith, 2 torsion springs and 1 hour labor $120, 10% off"'
            className="resize-none"
          />
          <Button onClick={handleGenerate} disabled={busy} className="sm:self-end shrink-0">
            <Sparkles className="h-4 w-4 mr-1.5" />
            {busy ? "Building…" : "Create with AI"}
          </Button>
        </div>

        {pendingDraft && matches.length > 0 && (
          <div className="rounded-md border bg-muted/40 p-3 space-y-2.5">
            <div className="text-xs font-medium">
              I recognized {matches.length === 1 ? "a saved item" : `${matches.length} saved items`} in your catalog. Choose how to add {matches.length === 1 ? "it" : "them"}:
            </div>
            <div className="space-y-2">
              {matches.map((m) => (
                <div key={m.index} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded border bg-background p-2 text-xs">
                  <div>
                    <span className="font-medium">"{m.requestedName}"</span>
                    <span className="text-muted-foreground"> → matches </span>
                    <Badge variant="secondary" className="text-[11px]">
                      {m.product.name} · {money(m.product.unit_price)}
                      {m.product.sku ? ` (${m.product.sku})` : ""}
                    </Badge>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant={m.choice === "saved" ? "default" : "outline"}
                      className="h-7 text-xs"
                      onClick={() => setMatches((prev) => prev.map((x) => (x.index === m.index ? { ...x, choice: "saved" } : x)))}
                    >
                      <Check className="h-3 w-3 mr-1" /> Use saved
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={m.choice === "new" ? "default" : "outline"}
                      className="h-7 text-xs"
                      onClick={() => setMatches((prev) => prev.map((x) => (x.index === m.index ? { ...x, choice: "new" } : x)))}
                    >
                      <Plus className="h-3 w-3 mr-1" /> Add as new
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => { setPendingDraft(null); setMatches([]); }}>Cancel</Button>
              <Button type="button" size="sm" onClick={() => finalize(pendingDraft, matches)}>Continue to editor</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}