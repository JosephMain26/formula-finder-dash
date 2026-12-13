import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/lib/auth-context";
import { deleteMyAccount } from "@/lib/account.functions";

/** "Delete my account" with a typed confirmation. Shown to any signed-in user. */
export function DeleteAccountCard() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const remove = useServerFn(deleteMyAccount);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  if (!user) return null;

  async function confirm() {
    setBusy(true);
    try {
      const res = await remove({ data: { confirm: "DELETE" } });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setOpen(false);
      await signOut().catch(() => undefined);
      toast.success("Your account has been deleted.");
      navigate({ to: "/auth" });
    } catch {
      toast.error("We couldn't delete your account. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-lg border border-destructive/40 bg-card p-4 sm:p-5 space-y-3">
      <div>
        <h2 className="text-base font-semibold">Delete my account</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Permanently removes your sign-in ({user.email}), your profile and your access. Jobs, invoices,
          expenses and other business records stay with the company, without your name attached as their creator.
          This cannot be undone.
        </p>
      </div>
      <AlertDialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setText(""); }}>
        <AlertDialogTrigger asChild>
          <Button variant="destructive" className="min-h-11">
            <Trash2 className="h-4 w-4 mr-2" /> Delete my account
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              Your sign-in and profile will be removed right away and you will be signed out. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="delete-confirm">Type DELETE to confirm</Label>
            <Input id="delete-confirm" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" autoCapitalize="characters" />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <Button variant="destructive" disabled={busy || text.trim() !== "DELETE"} onClick={confirm}>
              {busy ? "Deleting…" : "Delete account"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
