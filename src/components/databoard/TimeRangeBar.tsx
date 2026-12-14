import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { DatePickerField } from "@/components/DatePickerField";
import { Calendar, ChevronDown, Radio, Plus, Trash2 } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { DateRange } from "@/components/DateRangePresets";

type RangeKey =
  | "today"
  | "yesterday"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "this_year"
  | "custom";

function fmt(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function startOfWeek(d: Date) {
  const x = new Date(d);
  const diff = (x.getDay() + 6) % 7; // Mon = 0
  x.setDate(x.getDate() - diff);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function resolveRange(key: RangeKey, custom?: DateRange | null): DateRange | null {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  switch (key) {
    case "today":
      return { from: fmt(today), to: fmt(today) };
    case "yesterday": {
      const y = new Date(today); y.setDate(y.getDate() - 1);
      return { from: fmt(y), to: fmt(y) };
    }
    case "this_week": {
      const s = startOfWeek(today);
      return { from: fmt(s), to: fmt(today) };
    }
    case "last_week": {
      const s = startOfWeek(today); s.setDate(s.getDate() - 7);
      const e = new Date(s); e.setDate(e.getDate() + 6);
      return { from: fmt(s), to: fmt(e) };
    }
    case "this_month": {
      const s = new Date(today.getFullYear(), today.getMonth(), 1);
      return { from: fmt(s), to: fmt(today) };
    }
    case "last_month": {
      const s = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const e = new Date(today.getFullYear(), today.getMonth(), 0);
      return { from: fmt(s), to: fmt(e) };
    }
    case "this_year": {
      const s = new Date(today.getFullYear(), 0, 1);
      return { from: fmt(s), to: fmt(today) };
    }
    case "custom":
      return custom || null;
  }
}

const PRESETS: { key: RangeKey; label: string }[] = [
  { key: "today", label: "Live (Today)" },
  { key: "yesterday", label: "Yesterday" },
  { key: "this_week", label: "This week" },
  { key: "last_week", label: "Last week" },
  { key: "this_month", label: "This month" },
  { key: "last_month", label: "Last month" },
  { key: "this_year", label: "This year" },
];

function shortDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-US", {
    month: "short", day: "numeric", ...(y !== new Date().getFullYear() ? { year: "numeric" as const } : {}),
  });
}

/** "Nov 30 – Dec 6" (or one date when the range is a single day). */
export function formatRangeShort(r: DateRange | null): string {
  if (!r) return "";
  return r.from === r.to ? shortDate(r.from) : `${shortDate(r.from)} – ${shortDate(r.to)}`;
}

export interface SavedRange {
  id: string;
  name: string;
  from: string;
  to: string;
}

interface Props {
  rangeKey: RangeKey;
  customRange: DateRange | null;
  savedRanges: SavedRange[];
  onChange: (key: RangeKey, custom: DateRange | null) => void;
  onSaveRange: (r: SavedRange) => void;
  onDeleteSaved: (id: string) => void;
}

export function TimeRangeBar({
  rangeKey,
  customRange,
  savedRanges,
  onChange,
  onSaveRange,
  onDeleteSaved,
}: Props) {
  const [customOpen, setCustomOpen] = useState(false);
  const [from, setFrom] = useState(customRange?.from || "");
  const [to, setTo] = useState(customRange?.to || "");
  const [savedOpen, setSavedOpen] = useState(false);
  const [name, setName] = useState("");

  useEffect(() => {
    setFrom(customRange?.from || "");
    setTo(customRange?.to || "");
  }, [customRange]);

  const resolved = useMemo(() => resolveRange(rangeKey, customRange), [rangeKey, customRange]);
  const isLive = rangeKey === "today";
  const [sheetOpen, setSheetOpen] = useState(false);
  const currentLabel =
    rangeKey === "custom"
      ? savedRanges.find((s) => s.from === customRange?.from && s.to === customRange?.to)?.name || "Custom"
      : PRESETS.find((p) => p.key === rangeKey)?.label || "Date range";

  return (
    <>
    {/* Phones/tablets: one compact button; the options live in a bottom sheet. */}
    <div className="sticky top-0 z-10 lg:hidden">
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full justify-start gap-1.5 bg-card px-3 font-normal shadow-sm"
        aria-haspopup="dialog"
        onClick={() => setSheetOpen(true)}
      >
        {isLive ? <Radio className="h-3.5 w-3.5 shrink-0 animate-pulse text-emerald-600" /> : <Calendar className="h-3.5 w-3.5 shrink-0" />}
        <span className="shrink-0 font-medium">{currentLabel}</span>
        <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
        {resolved && <span className="min-w-0 truncate text-muted-foreground">· {formatRangeShort(resolved)}</span>}
      </Button>
    </div>

    <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
      <SheetContent
        side="bottom"
        className="max-h-[85dvh] overflow-y-auto rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:hidden"
      >
        <SheetHeader className="text-left">
          <SheetTitle className="text-base">Date range</SheetTitle>
          <SheetDescription className="text-xs">
            {currentLabel}{resolved ? ` · ${formatRangeShort(resolved)}` : ""}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {PRESETS.map((p) => (
            <Button
              key={p.key}
              type="button"
              variant={rangeKey === p.key ? "default" : "outline"}
              className="h-11"
              onClick={() => { onChange(p.key, null); setSheetOpen(false); }}
            >
              {p.label}
            </Button>
          ))}
        </div>

        <div className="mt-4 space-y-2 border-t pt-3">
          <div className="text-xs font-medium text-muted-foreground">Custom</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium">From</label>
              <DatePickerField value={from} onChange={setFrom} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">To</label>
              <DatePickerField value={to} onChange={setTo} />
            </div>
          </div>
          <Button
            type="button"
            className="h-11 w-full"
            variant={rangeKey === "custom" ? "default" : "outline"}
            disabled={!from || !to}
            onClick={() => { onChange("custom", { from, to }); setSheetOpen(false); }}
          >
            Apply custom range
          </Button>
        </div>

        <div className="mt-4 space-y-2 border-t pt-3">
          <div className="text-xs font-medium text-muted-foreground">Saved ({savedRanges.length})</div>
          {savedRanges.length === 0 && <div className="text-xs text-muted-foreground">No saved ranges yet.</div>}
          {savedRanges.map((s) => (
            <div key={s.id} className="flex items-center gap-1">
              <button
                type="button"
                className="min-h-11 min-w-0 flex-1 rounded-md border px-3 py-1.5 text-left text-sm hover:bg-accent"
                onClick={() => { onChange("custom", { from: s.from, to: s.to }); setSheetOpen(false); }}
              >
                <div className="truncate font-medium">{s.name}</div>
                <div className="text-xs text-muted-foreground">{formatRangeShort({ from: s.from, to: s.to })}</div>
              </button>
              <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`Delete ${s.name}`} onClick={() => onDeleteSaved(s.id)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Input placeholder="Name this range" value={name} onChange={(e) => setName(e.target.value)} className="h-11" />
            <Button
              type="button"
              variant="outline"
              className="h-11"
              disabled={!name.trim() || !resolved}
              onClick={() => {
                if (!resolved) return;
                onSaveRange({ id: Math.random().toString(36).slice(2, 10), name: name.trim(), from: resolved.from, to: resolved.to });
                setName("");
              }}
            >
              <Plus className="mr-1 h-4 w-4" /> Save
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>

    <div className="hidden lg:flex flex-wrap items-center gap-2 p-2 border rounded-lg bg-card sticky top-0 z-10">
      {isLive && (
        <span className="inline-flex items-center gap-1 text-xs text-emerald-600 font-medium">
          <Radio className="h-3 w-3 animate-pulse" /> LIVE
        </span>
      )}
      {PRESETS.map((p) => (
        <Button
          key={p.key}
          size="sm"
          variant={rangeKey === p.key ? "default" : "outline"}
          onClick={() => onChange(p.key, null)}
        >
          {p.label}
        </Button>
      ))}

      <Popover open={customOpen} onOpenChange={setCustomOpen}>
        <PopoverTrigger asChild>
          <Button size="sm" variant={rangeKey === "custom" ? "default" : "outline"}>
            <Calendar className="h-3.5 w-3.5 mr-1" /> Custom
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 space-y-2">
          <div>
            <label className="text-xs font-medium mb-1 block">From</label>
            <DatePickerField value={from} onChange={setFrom} />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block">To</label>
            <DatePickerField value={to} onChange={setTo} />
          </div>
          <Button
            size="sm"
            className="w-full"
            disabled={!from || !to}
            onClick={() => {
              onChange("custom", { from, to });
              setCustomOpen(false);
            }}
          >
            Apply
          </Button>
        </PopoverContent>
      </Popover>

      <Popover open={savedOpen} onOpenChange={setSavedOpen}>
        <PopoverTrigger asChild>
          <Button size="sm" variant="outline">Saved ({savedRanges.length})</Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 space-y-2">
          {savedRanges.length === 0 && (
            <div className="text-xs text-muted-foreground">No saved ranges yet.</div>
          )}
          {savedRanges.map((s) => (
            <div key={s.id} className="flex items-center gap-1">
              <button
                className="flex-1 text-left px-2 py-1 rounded hover:bg-accent text-sm"
                onClick={() => {
                  onChange("custom", { from: s.from, to: s.to });
                  setSavedOpen(false);
                }}
              >
                <div className="font-medium">{s.name}</div>
                <div className="text-xs text-muted-foreground">{s.from} → {s.to}</div>
              </button>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onDeleteSaved(s.id)}>
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </Button>
            </div>
          ))}
          <div className="border-t pt-2 space-y-2">
            <Input placeholder="Name this range" value={name} onChange={(e) => setName(e.target.value)} />
            <Button
              size="sm"
              className="w-full"
              disabled={!name.trim() || !resolved}
              onClick={() => {
                if (!resolved) return;
                onSaveRange({ id: Math.random().toString(36).slice(2, 10), name: name.trim(), from: resolved.from, to: resolved.to });
                setName("");
              }}
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Save current range
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      {resolved && (
        <span className="ml-auto text-xs text-muted-foreground font-mono">
          {resolved.from} → {resolved.to}
        </span>
      )}
    </div>
    </>
  );
}

export type { RangeKey };
