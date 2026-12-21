import { useState } from "react";
import { Check, ChevronDown, LayoutDashboard, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { HomeView, HomeViews } from "@/lib/homeViews";

type Props = {
  views: HomeViews;
  activeId: string | null;
  isAdmin: boolean;
  onApply: (view: HomeView) => void;
  onStandard: () => void;
  onSaveNew: (name: string) => void;
  /** Saves the current layout into the active view (or into the person's own copy of a team view). */
  onUpdate: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  onToggleDefault: () => void;
  onReset: () => void;
  onTeam: () => void;
};

/** Header dropdown: switch between saved views and save, rename, update, delete or default the current one. */
export function ViewsMenu({
  views, activeId, isAdmin, onApply, onStandard, onSaveNew, onUpdate, onRename, onDelete, onToggleDefault, onReset, onTeam,
}: Props) {
  const [naming, setNaming] = useState<{ mode: "new" | "rename"; value: string } | null>(null);

  const activeOwn = views.own.find((v) => v.id === activeId) ?? null;
  const activeTeam = activeOwn ? null : views.team.find((v) => v.id === activeId) ?? null;
  // Team views the person has not made their own copy of yet.
  const teamList = views.assigned.filter((t) => !views.own.some((v) => v.source_view_id === t.id));
  const adminSource = activeOwn?.source_view_id ? views.team.find((t) => t.id === activeOwn.source_view_id) ?? null : null;
  const label = activeOwn?.name ?? activeTeam?.name ?? "Standard";

  function submitName() {
    const name = naming?.value.trim();
    if (!naming || !name) return;
    if (naming.mode === "new") onSaveNew(name); else onRename(name);
    setNaming(null);
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="max-w-[16rem] justify-between gap-2">
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            <span className="truncate">View: {label}</span>
            <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>My views</DropdownMenuLabel>
          <DropdownMenuItem onSelect={onStandard}>
            <Check className={`h-4 w-4 ${activeId === null ? "" : "opacity-0"}`} /> Standard
          </DropdownMenuItem>
          {views.own.map((v) => (
            <DropdownMenuItem key={v.id} onSelect={() => onApply(v)}>
              <Check className={`h-4 w-4 shrink-0 ${v.id === activeId ? "" : "opacity-0"}`} />
              <span className="min-w-0 flex-1 truncate">{v.name}</span>
              {v.is_default && <Star className="h-3.5 w-3.5 shrink-0 fill-current text-primary" aria-label="Default" />}
            </DropdownMenuItem>
          ))}
          {teamList.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>From your admin</DropdownMenuLabel>
              {teamList.map((v) => (
                <DropdownMenuItem key={v.id} onSelect={() => onApply(v)}>
                  <Check className={`h-4 w-4 shrink-0 ${v.id === activeId ? "" : "opacity-0"}`} />
                  <span className="min-w-0 flex-1 truncate">{v.name}</span>
                </DropdownMenuItem>
              ))}
            </>
          )}
          <DropdownMenuSeparator />
          {activeOwn && <DropdownMenuItem onSelect={onUpdate}>Update “{activeOwn.name}”</DropdownMenuItem>}
          {activeTeam && <DropdownMenuItem onSelect={onUpdate}>Save my changes to this view</DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => setNaming({ mode: "new", value: "" })}>Save as new view…</DropdownMenuItem>
          {activeOwn && (
            <>
              <DropdownMenuItem onSelect={() => setNaming({ mode: "rename", value: activeOwn.name })}>Rename…</DropdownMenuItem>
              <DropdownMenuItem onSelect={onToggleDefault}>{activeOwn.is_default ? "Remove as default" : "Set as default"}</DropdownMenuItem>
              {adminSource && <DropdownMenuItem onSelect={onReset}>Reset to admin view</DropdownMenuItem>}
              <DropdownMenuItem onSelect={onDelete} className="text-destructive focus:text-destructive">Delete view</DropdownMenuItem>
            </>
          )}
          {isAdmin && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onTeam}>Team views…</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={naming !== null} onOpenChange={(o) => !o && setNaming(null)}>
        <DialogContent compact className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{naming?.mode === "rename" ? "Rename view" : "Save as new view"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); submitName(); }} className="space-y-4">
            <Input
              autoFocus aria-label="View name" placeholder="View name" maxLength={60}
              value={naming?.value ?? ""} onChange={(e) => setNaming((n) => (n ? { ...n, value: e.target.value } : n))}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNaming(null)}>Cancel</Button>
              <Button type="submit" disabled={!naming?.value.trim()}>Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
