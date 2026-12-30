import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { loginGate, loginFailed } from "@/lib/mfa.functions";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";

const REMEMBER_KEY = "lovable.rememberMe";

export const Route = createFileRoute("/auth")({
  component: AuthPage,
  head: () => ({
    meta: [
      { title: "Sign in - Jobz Track" },
      { name: "description", content: "Sign in or create your account" },
      { property: "og:title", content: "Sign in - Jobz Track" },
      { property: "og:description", content: "Sign in or create your account" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [isInvite] = useState(() => {
    if (typeof window === "undefined") return false;
    const search = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    return search.has("invite") || search.get("type") === "invite" || hash.get("type") === "invite";
  });
  const gate = useServerFn(loginGate);
  const reportFailed = useServerFn(loginFailed);
  const [rememberMe, setRememberMe] = useState(() => {
    if (typeof window === "undefined") return true;
    const saved = localStorage.getItem(REMEMBER_KEY);
    return saved === null ? true : saved === "1";
  });

  function applyRememberFlag(remember: boolean) {
    if (typeof window === "undefined") return;
    localStorage.setItem(REMEMBER_KEY, remember ? "1" : "0");
    if (remember) {
      sessionStorage.removeItem("lovable.ephemeral");
    } else {
      sessionStorage.setItem("lovable.ephemeral", "1");
    }
  }

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    applyRememberFlag(rememberMe);
    const mail = email.trim().toLowerCase();
    // 5 wrong passwords lock sign-in for this account for 15 minutes.
    const lock = await gate({ data: { email: mail } }).catch(() => ({ minutes: 0, blocked: false }));
    if (lock.blocked) {
      setBusy(false);
      toast.error("This email address is blocked.");
      return;
    }
    if (lock.minutes > 0) {
      setBusy(false);
      toast.error(`Too many wrong passwords. Try again in ${lock.minutes} minute${lock.minutes === 1 ? "" : "s"}.`);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email: mail, password });
    if (error) {
      const failed = /invalid login credentials/i.test(error.message)
        ? await reportFailed({ data: { email: mail } }).catch(() => null)
        : null;
      setBusy(false);
      toast.error(failed?.locked ? "Too many wrong passwords. Sign-in is locked for 15 minutes." : error.message);
      return;
    }
    setBusy(false);
    toast.success("Signed in");
    navigate({ to: "/" });
  }

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const gateRes = await gate({ data: { email: email.trim().toLowerCase() } }).catch(() => ({ blocked: false }));
    if (gateRes.blocked) {
      setBusy(false);
      toast.error("This email address is blocked.");
      return;
    }
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
        data: { full_name: displayName.trim() || email.split("@")[0] },
      },
    });
    setBusy(false);
    if (error) {
      toast.error(/database error saving new user|sign-up is closed/i.test(error.message)
        ? "Sign-up is closed. Ask an admin for an invite."
        : error.message);
      return;
    }
    toast.success("Account created — signing you in…");
    // Auto-confirm is on, so session should be set
    navigate({ to: "/" });
  }

  async function handleGoogle() {
    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/` },
    });
    if (error) {
      setBusy(false);
      toast.error(error.message);
    }
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle><BrandLogo variant="color" className="h-10" /></CardTitle>
          <p className="text-sm text-muted-foreground">Sign in to your account</p>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="signin">
            <TabsList className={`grid w-full ${isInvite ? "grid-cols-2" : "grid-cols-1"}`}>
              <TabsTrigger value="signin">Sign In</TabsTrigger>
              {isInvite && <TabsTrigger value="signup">Sign Up</TabsTrigger>}
            </TabsList>

            <TabsContent value="signin" className="mt-4 space-y-4">
              <form onSubmit={handleSignIn} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="si-email">Email</Label>
                  <Input id="si-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="si-pw">Password</Label>
                  <Input id="si-pw" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="si-remember"
                    checked={rememberMe}
                    onCheckedChange={(v) => setRememberMe(v === true)}
                  />
                  <Label htmlFor="si-remember" className="text-sm font-normal cursor-pointer">
                    Remember me
                  </Label>
                </div>
                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? "Signing in…" : "Sign In"}
                </Button>
              </form>
            </TabsContent>

            {isInvite && <TabsContent value="signup" className="mt-4 space-y-4">
              <form onSubmit={handleSignUp} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="su-name">Name</Label>
                  <Input id="su-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Your name" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="su-email">Email</Label>
                  <Input id="su-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="su-pw">Password (at least 10 characters)</Label>
                  <Input id="su-pw" type="password" required minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? "Creating account…" : "Create Account"}
                </Button>
              </form>
            </TabsContent>}
          </Tabs>

          <div className="my-4 flex items-center gap-2">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">or</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <Button variant="outline" className="w-full" onClick={handleGoogle} disabled={busy}>
            Continue with Google
          </Button>

          <p className="mt-4 text-center text-xs text-muted-foreground">
            By continuing you agree to our{" "}
            <Link to="/terms" className="underline underline-offset-4 hover:text-foreground">Terms</Link> and{" "}
            <Link to="/privacy" className="underline underline-offset-4 hover:text-foreground">Privacy Policy</Link>.{" "}
            <Link to="/support" className="underline underline-offset-4 hover:text-foreground">Support</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
