import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { sendMfaEmailCode, verifyMfaEmailCode, completeMfaTotp } from "@/lib/mfa.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BrandLogo } from "@/components/BrandLogo";

/** Second sign-in step: a 6-digit code by email or from an authenticator app. */
export function MfaChallenge({ method, onPassed }: { method: "email" | "totp"; onPassed: () => void }) {
  const { user, signOut } = useAuth();
  const send = useServerFn(sendMfaEmailCode);
  const verify = useServerFn(verifyMfaEmailCode);
  const finishTotp = useServerFn(completeMfaTotp);
  const [code, setCode] = useState("");
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const sent = useRef(false);

  async function sendCode() {
    try {
      const r = await send();
      if (r.ok) toast.success("We emailed you a code.");
      else if (r.error) toast.error(r.error);
      setWait(r.retryIn);
    } catch {
      toast.error("We couldn't send the code. Please try again.");
    }
  }

  useEffect(() => {
    if (method !== "email" || sent.current) return;
    sent.current = true;
    void sendCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) { toast.error("Enter the 6-digit code."); return; }
    setBusy(true);
    try {
      let result: { ok: boolean; error?: string };
      if (method === "totp") {
        const { data: factors } = await supabase.auth.mfa.listFactors();
        const factorId = factors?.totp?.[0]?.id;
        if (!factorId) throw new Error("No authenticator app is set up. Ask an admin to let you skip the code once.");
        const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
        if (error) throw new Error("Wrong code. Try again.");
        result = await finishTotp({ data: { remember } });
      } else {
        result = await verify({ data: { code, remember } });
      }
      if (result.ok) { onPassed(); return; }
      toast.error(result.error || "Wrong code.");
      setCode("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
    setBusy(false);
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle><BrandLogo variant="color" className="h-10" /></CardTitle>
          <p className="text-sm text-muted-foreground">
            {method === "totp"
              ? "Enter the 6-digit code from your authenticator app."
              : `Enter the 6-digit code we emailed to ${user?.email ?? "you"}. It expires in 10 minutes.`}
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="mfa-code">Sign-in code</Label>
              <Input
                id="mfa-code" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6}
                className="text-center text-lg tracking-[0.4em]"
                value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="mfa-remember" checked={remember} onCheckedChange={(v) => setRemember(v === true)} />
              <Label htmlFor="mfa-remember" className="text-sm font-normal cursor-pointer">Remember this device for 30 days</Label>
            </div>
            <Button type="submit" className="w-full" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Verify"}</Button>
            <div className="flex items-center justify-between text-sm">
              {method === "email" ? (
                <Button type="button" variant="link" className="h-11 px-0" disabled={wait > 0} onClick={() => void sendCode()}>
                  {wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
                </Button>
              ) : <span />}
              <Button type="button" variant="link" className="h-11 px-0 text-muted-foreground" onClick={() => void signOut()}>Sign out</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
