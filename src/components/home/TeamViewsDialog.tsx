import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import type { HomeViewConfig } from "@/lib/homeLayout";
import { createHomeView, deleteHomeView, updateHomeView, type HomeView } from "@/lib/homeViews";

const ROLES = [
  { key: "admin", label: "Admins" },
  { key: "manager", label: "Managers" },
  { key: "user", label: "Users" },
  { key: "tech", label: "Technicians" },
];

type Person = { id: string; label: string };
type Draft = { id: string | null; name: string; roles: string[]; users: string[] };
const EMPTY: Draft = { id: null, name: "", roles: [], users: [] };

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/**
 * Admin only: create views from the current layout and assign them to roles or people.
 * The database refuses these writes for anyone who is not an admin.
 */
export function TeamViewsDialog({ open, onOpenChange, views, currentConfig, onChanged, onOpenView }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  views: HomeView[];
  currentConfig: () => HomeViewConfig;
  onChanged: () => void;
  onOpenView: (view: HomeView) => void;
}) {
  const [people, setPeople] = useState<Person[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(null);
    supabase.from("profiles").select("id, display_name, email").order("display_name").then(({ data }) => {
      setPeople((data ?? []).map((p) => ({ id: p.id, label: p.display_name || p.email || "Unnamed user" })));
    });
  }, [open]);

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await action();
      toast.success(done);
      onChanged();
      setDraft(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the team view");
    } finally {
      setBusy(false);
    }
  }

  function save() {
    if (!draft) return;
    const name = draft.name.trim();
    if (!name) return;
    const assignment = { name, assigned_roles: draft.roles, assigned_user_ids: draft.users };
    if (draft.id) void run(() => updateHomeView(draft.id!, assignment), "Team view saved");
    else void run(() => createHomeView({ ...assignment, config: currentConfig(), is_shared: true }), "Team view created");
  }

  const describe = (v: HomeView) => {
    const roles = ROLES.filter((r) => v.assigned_roles.includes(r.key)).map((r) => r.label);
    const n = v.assigned_user_ids.length;
    const parts = [...roles, ...(n ? [`${n} ${n === 1 ? "person" : "people"}`] : [])];
    return parts.length ? parts.join(", ") : "Not assigned to anyone yet";
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Team views</DialogTitle>
          <DialogDescription>
            An assigned view is where those people start. They can change their own copy and go back with “Reset to admin view”.
          </DialogDescription>
        </DialogHeader>

        {draft ? (
          <div className="space-y-4">
            <Input
              aria-label="Team view name" placeholder="View name" maxLength={60} autoFocus
              value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
            {!draft.id && <p className="text-xs text-muted-foreground">Uses the layout, cards, sizes, filters and columns you have on screen now.</p>}
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Assign to roles</legend>
              <div className="grid grid-cols-2 gap-2">
                {ROLES.map((r) => (
                  <label key={r.key} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                    <Checkbox checked={draft.roles.includes(r.key)} onCheckedChange={() => setDraft({ ...draft, roles: toggle(draft.roles, r.key) })} />
                    {r.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Assign to people</legend>
              <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border p-2">
                {people.length === 0 && <p className="text-sm text-muted-foreground">No users found.</p>}
                {people.map((p) => (
                  <label key={p.id} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                    <Checkbox checked={draft.users.includes(p.id)} onCheckedChange={() => setDraft({ ...draft, users: toggle(draft.users, p.id) })} />
                    <span className="truncate">{p.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDraft(null)} disabled={busy}>Cancel</Button>
              <Button onClick={save} disabled={busy || !draft.name.trim()}>{draft.id ? "Save" : "Create team view"}</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {views.length === 0 && <p className="text-sm text-muted-foreground">No team views yet.</p>}
            {views.map((v) => (
              <div key={v.id} className="space-y-2 rounded-lg border p-3">
                <div className="min-w-0">
                  <div className="truncate font-medium">{v.name}</div>
                  <div className="text-xs text-muted-foreground">{describe(v)}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => { onOpenView(v); onOpenChange(false); }}>Open</Button>
                  <Button size="sm" variant="outline" disabled={busy}
                    onClick={() => setDraft({ id: v.id, name: v.name, roles: v.assigned_roles, users: v.assigned_user_ids })}>
                    Name &amp; people
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy}
                    onClick={() => void run(() => updateHomeView(v.id, { config: currentConfig() }), "Team view updated from your current layout")}>
                    Update from current layout
                  </Button>
                  <Button size="sm" variant="ghost" className="text-destructive" disabled={busy}
                    onClick={() => { if (confirm(`Delete the team view “${v.name}”?`)) void run(() => deleteHomeView(v.id), "Team view deleted"); }}>
                    Delete
                  </Button>
                </div>
              </div>
            ))}
            <Button onClick={() => setDraft(EMPTY)}>New team view from current layout</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
