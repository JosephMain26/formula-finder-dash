import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { getSecurityInfo, setMfaMethod, removeAuthenticator, signOutEverywhere } from "@/lib/mfa.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Info = { method: "email" | "totp"; hasTotp: boolean };
type Enroll = { id: string; qr: string; secret: string };

/** Each person's own sign-in security: code method, authenticator app, sign out everywhere. */
export function SecuritySettings() {
  const { signOut } = useAuth();
  const load = useServerFn(getSecurityInfo);
  const saveMethod = useServerFn(setMfaMethod);
  const remove = useServerFn(removeAuthenticator);
  const signOutAll = useServerFn(signOutEverywhere);
  const [info, setInfo] = useState<Info | null>(null);
  const [enroll, setEnroll] = useState<Enroll | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = () => load().then(setInfo).catch(() => setInfo({ method: "email", hasTotp: false }));
  useEffect(() => { void refresh(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>, done: string) {
    setBusy(true);
    try {
      const r = await fn();
      if (r.ok) toast.success(done); else toast.error(r.error || "That didn't work. Please try again.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "That didn't work. Please try again.");
    }
    await refresh();
    setBusy(false);
  }

  async function startEnroll() {
    setBusy(true);
    const { data: all } = await supabase.auth.mfa.listFactors();
    for (const f of all?.all ?? []) if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Jobz Track ${Date.now()}` });
    setBusy(false);
    if (error || !data) { toast.error(error?.message || "We couldn't start the setup."); return; }
    setCode("");
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function confirmEnroll() {
    if (!enroll) return;
    await run(async () => {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: enroll.id, code });
      if (error) return { ok: false, error: "Wrong code. Try again." };
      const saved = await saveMethod({ data: { method: "totp" } });
      if (saved.ok) setEnroll(null);
      return saved;
    }, "Authenticator app is on.");
  }

  async function everywhere() {
    setBusy(true);
    try { await signOutAll(); } catch { /* the local sign-out below still runs */ }
    await signOut();
  }

  if (!info) return null;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Sign-in security</CardTitle></CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="space-y-2">
          <p className="text-muted-foreground">After your password you enter a 6-digit code. Choose where the code comes from.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={info.method === "email" ? "default" : "outline"} disabled={busy || info.method === "email"}
              onClick={() => run(() => saveMethod({ data: { method: "email" } }), "Codes will come by email.")}>Code by email</Button>
            <Button size="sm" variant={info.method === "totp" ? "default" : "outline"} disabled={busy || info.method === "totp" || !info.hasTotp}
              onClick={() => run(() => saveMethod({ data: { method: "totp" } }), "Codes will come from your authenticator app.")}>Authenticator app</Button>
          </div>
        </div>

        <div className="space-y-2 border-t pt-4">
          {info.hasTotp ? (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => remove(), "Authenticator app removed. Codes will come by email.")}>Remove authenticator app</Button>
          ) : !enroll ? (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void startEnroll()}>Set up authenticator app</Button>
          ) : (
            <div className="space-y-2">
              <p>Scan this with your authenticator app, then enter the 6-digit code it shows.</p>
              <img src={enroll.qr} alt="Authenticator setup QR code" className="h-44 w-44 rounded bg-white p-2" />
              <p className="break-all text-xs text-muted-foreground">Or type this key: {enroll.secret}</p>
              <div className="flex flex-wrap gap-2">
                <Input className="w-32" inputMode="numeric" maxLength={6} placeholder="123456" value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
                <Button size="sm" disabled={busy || code.length !== 6} onClick={() => void confirmEnroll()}>Confirm</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setEnroll(null)}>Cancel</Button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-2 border-t pt-4">
          <p className="text-muted-foreground">Signs you out on every phone and computer and forgets all remembered devices.</p>
          <Button size="sm" variant="destructive" disabled={busy} onClick={() => void everywhere()}>Sign out of all devices</Button>
        </div>
      </CardContent>
    </Card>
  );
}
