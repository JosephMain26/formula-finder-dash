import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ClipboardPaste, Sparkles, Check, Plus } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { readClipboardText } from "@/lib/clipboard";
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

const PROMPT_MAX = 1000;
const CLIENT_MATCH_LIMIT = 50;

function matchingClientsForPrompt(prompt: string, clients: ClientRef[]) {
  const promptWords = new Set(
    (prompt.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => word.length >= 3),
  );
  if (promptWords.size === 0) return [];

  return clients
    .filter((client) => {
      const searchable = [client.name, client.email, client.phone].filter(Boolean).join(" ").toLowerCase();
      const words = searchable.match(/[\p{L}\p{N}]+/gu) ?? [];
      return words.some((word) => word.length >= 3 && promptWords.has(word));
    })
    .slice(0, CLIENT_MATCH_LIMIT);
}

/** Height and top of the area above the on-screen keyboard, so the sheet's button stays visible while typing. */
function useVisibleViewport(active: boolean) {
  const [box, setBox] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!active || !vv) { setBox(null); return; }
    const update = () => setBox({ height: vv.height, top: vv.offsetTop });
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [active]);
  return box;
}

export function SmartCreateBox({ products, clients, onDraftReady }: Props) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const viewport = useVisibleViewport(sheetOpen);

  async function pasteFromClipboard() {
    const t = await readClipboardText();
    if (t.trim()) setPrompt((prev) => (prev.trim() ? `${prev.trimEnd()}\n${t}` : t));
    else toast.error("Couldn't read the clipboard. Press and hold the box, then choose Paste.");
  }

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
    if (text.length > PROMPT_MAX) { toast.error(`Please keep your request to ${PROMPT_MAX} characters or fewer.`); return; }
    setBusy(true);
    try {
      const res = await runParse({
        data: {
          prompt: text,
          products: products.filter((p) => p.active).map((p) => ({
            id: p.id, name: p.name, sku: p.sku, unit_price: Number(p.unit_price) || 0, unit: p.unit,
          })),
          clients: matchingClientsForPrompt(text, clients).map((c) => ({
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

      setSheetOpen(false);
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
        {/* Phones/tablets: one line that opens a full-screen writing sheet. */}
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          disabled={busy}
          className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-background px-3 text-left text-base text-muted-foreground lg:hidden"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 truncate">{busy ? "Building…" : prompt.trim() || "Create with AI…"}</span>
        </button>

        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent
            side="bottom"
            className="bottom-auto top-0 flex h-dvh flex-col gap-3 border-t-0 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden"
            style={viewport ? { height: viewport.height, top: viewport.top } : undefined}
          >
            <div className="pr-8">
              <SheetTitle className="text-base">Create with AI</SheetTitle>
              <SheetDescription className="text-xs">
                Describe the estimate or invoice: client, items, prices, discounts.
              </SheetDescription>
            </div>
            <Textarea
              autoFocus
              maxLength={PROMPT_MAX}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder='e.g. "Estimate for John Smith, 2 torsion springs and 1 hour labor $120, 10% off"'
              className="h-[150px] min-h-[150px] shrink-0 resize-none overflow-y-auto text-base leading-6"
            />
            <div className="-mt-2 text-right text-[11px] text-muted-foreground">
              {prompt.length}/{PROMPT_MAX} characters
            </div>
            <div className="flex shrink-0 flex-col gap-2">
              <Button type="button" variant="outline" className="h-11" onClick={pasteFromClipboard} disabled={busy}>
                <ClipboardPaste className="h-4 w-4 mr-1.5" /> Paste
              </Button>
              <Button type="button" className="h-12 text-base" onClick={handleGenerate} disabled={busy}>
                <Sparkles className="h-5 w-5 mr-2" />
                {busy ? "Building…" : "Create with AI"}
              </Button>
            </div>
          </SheetContent>
        </Sheet>

        <div className="hidden lg:block space-y-1">
          <div className="flex flex-row gap-2">
            <Textarea
              rows={4}
              maxLength={PROMPT_MAX}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); handleGenerate(); }
              }}
              placeholder='Tell me what to create — e.g. "Estimate for John Smith, 2 torsion springs and 1 hour labor $120, 10% off"'
              className="h-[200px] min-h-[200px] min-w-0 flex-1 resize-none overflow-y-auto"
            />
            <Button onClick={handleGenerate} disabled={busy} className="self-end shrink-0">
              <Sparkles className="h-4 w-4 mr-1.5" />
              {busy ? "Building…" : "Create with AI"}
            </Button>
          </div>
          <div className="text-right text-[11px] text-muted-foreground">
            {prompt.length}/{PROMPT_MAX} characters
          </div>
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