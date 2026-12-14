import { useMemo, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { money } from "@/lib/billing";
import { categoryLabel, type Product, type ProductCategory } from "@/lib/products";
import { categoryScope, searchProducts } from "@/lib/productSearch";

interface Props {
  products: Product[];
  cats: ProductCategory[];
  /** Products last used on estimates/invoices, newest first. */
  recent: Product[];
  /** Selected category chip ("all" or a category id). */
  category: string;
  onCategoryChange: (id: string) => void;
  onAdd: (p: Product) => void;
  onAddCustom: (text: string) => void;
}

/** Searchable catalog picker: a popover on desktop, a full-screen sheet on phones. Stays open to add several items. */
export function ProductPicker({ products, cats, recent, category, onCategoryChange, onAdd, onAddCustom }: Props) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [added, setAdded] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  function onOpenChange(v: boolean) {
    setOpen(v);
    if (v) {
      setQuery("");
      setAdded(0);
    }
  }

  const catById = useMemo(() => new Map(cats.map((c) => [c.id, c])), [cats]);
  const text = query.trim();

  const { recentRows, groups, total } = useMemo(() => {
    const scope = categoryScope(category === "all" ? null : category, cats);
    const inScope = (p: Product) => p.active && (!scope || (!!p.category_id && scope.has(p.category_id)));
    const matches = searchProducts(products.filter(inScope), text);
    if (text) {
      return { recentRows: [] as Product[], groups: [{ key: "results", heading: "", rows: matches }], total: matches.length };
    }
    const byCat = new Map<string, Product[]>();
    for (const p of matches) {
      const key = p.category_id && catById.has(p.category_id) ? p.category_id : "";
      const list = byCat.get(key);
      if (list) list.push(p);
      else byCat.set(key, [p]);
    }
    const ordered = [
      ...cats.filter((c) => byCat.has(c.id)).map((c) => ({ key: c.id, heading: categoryLabel(c, cats), rows: byCat.get(c.id) ?? [] })),
      ...(byCat.has("") ? [{ key: "none", heading: "Uncategorized", rows: byCat.get("") ?? [] }] : []),
    ];
    return { recentRows: recent.filter(inScope), groups: ordered, total: matches.length };
  }, [products, cats, catById, recent, category, text]);

  function add(p: Product) {
    onAdd(p);
    setAdded((n) => n + 1);
    toast.success(`Added ${p.name}`, { duration: 1500 });
  }

  function addCustom() {
    if (!text) return;
    onAddCustom(text);
    setAdded((n) => n + 1);
    toast.success(`Added "${text}" as a custom line`, { duration: 1500 });
    setQuery("");
    inputRef.current?.focus();
  }

  const row = (p: Product, prefix: string) => {
    const price = Number(p.unit_price) || 0;
    const cat = p.category_id ? catById.get(p.category_id) : undefined;
    const meta = [p.sku, cat ? categoryLabel(cat, cats) : null].filter(Boolean).join(" · ");
    return (
      <CommandItem
        key={`${prefix}${p.id}`}
        value={`${prefix}${p.id}`}
        onSelect={() => add(p)}
        className="min-h-12 cursor-pointer items-start gap-3 px-3 py-2.5"
      >
        <div className="min-w-0 flex-1">
          <div className="break-words text-sm font-medium leading-snug">{p.name}</div>
          {meta && <div className="mt-0.5 break-words text-xs text-muted-foreground">{meta}</div>}
        </div>
        <div className="shrink-0 pt-0.5 text-sm tabular-nums">{price > 0 ? money(price) : "—"}</div>
      </CommandItem>
    );
  };

  const chip = (id: string, label: string) => (
    <button
      key={id}
      type="button"
      onClick={() => onCategoryChange(id)}
      aria-pressed={category === id}
      className={cn(
        "shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs transition-colors",
        category === id ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent",
      )}
    >
      {label}
    </button>
  );

  const body = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <span className="text-sm font-semibold">Add product</span>
        <div className="flex items-center gap-2">
          {added > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-primary" aria-live="polite">
              Added <Check className="h-3.5 w-3.5" /> ({added})
            </span>
          )}
          <Button type="button" size="sm" className="h-9 px-4" onClick={() => setOpen(false)}>Done</Button>
        </div>
      </div>
      <Command shouldFilter={false} className="min-h-0 flex-1 rounded-none">
        <CommandInput
          ref={inputRef}
          value={query}
          onValueChange={setQuery}
          placeholder="Search name, SKU or description"
          className="h-12 text-base"
        />
        <div className="flex gap-1.5 overflow-x-auto border-b px-3 py-2">
          {chip("all", "All")}
          {cats.map((c) => chip(c.id, categoryLabel(c, cats)))}
        </div>
        <CommandList className={cn("flex-1", isMobile ? "max-h-none" : "max-h-[min(50vh,420px)]")}>
          {recentRows.length > 0 && (
            <CommandGroup heading="Recently used">{recentRows.map((p) => row(p, "recent-"))}</CommandGroup>
          )}
          {groups.map((g) =>
            g.rows.length ? (
              <CommandGroup key={g.key} {...(g.heading ? { heading: g.heading } : {})}>
                {g.rows.map((p) => row(p, ""))}
              </CommandGroup>
            ) : null,
          )}
          {total === 0 && (
            <div className="p-2">
              <p className="px-2 py-3 text-center text-sm text-muted-foreground">
                {text ? "No products match." : "No products in this category."}
              </p>
              {text && (
                <CommandGroup>
                  <CommandItem value="__custom__" onSelect={addCustom} className="min-h-12 cursor-pointer gap-2 px-3">
                    <Plus className="h-4 w-4" />
                    <span className="break-words">Add &lsquo;{text}&rsquo; as a custom line</span>
                  </CommandItem>
                </CommandGroup>
              )}
            </div>
          )}
        </CommandList>
      </Command>
    </div>
  );

  const trigger = (
    <Button type="button" variant="outline" size="sm">
      <Plus className="h-3.5 w-3.5 mr-1" /> Add product
    </Button>
  );
  const focusSearch = (e: Event) => {
    e.preventDefault();
    inputRef.current?.focus();
  };

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent
          side="bottom"
          onOpenAutoFocus={focusSearch}
          className="flex h-[100dvh] flex-col gap-0 p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] [&>button]:hidden"
        >
          <SheetTitle className="sr-only">Add product</SheetTitle>
          <SheetDescription className="sr-only">Search the catalog and tap a product to add it as a line item.</SheetDescription>
          {body}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[460px] max-w-[calc(100vw-2rem)] p-0"
        onOpenAutoFocus={focusSearch}
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
      >
        {body}
      </PopoverContent>
    </Popover>
  );
}
