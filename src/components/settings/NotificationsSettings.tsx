import { useCallback, useEffect, useState } from "react";
import { BellRing, Lock } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { getPref, loadUserPrefs, saveUserPrefs } from "@/lib/userPrefs";
import { sendTestPush } from "@/lib/push.functions";
import { disablePush, enablePush, getPushStatus, PUSH_STATUS_TEXT, type PushStatus } from "@/lib/pushClient";
import {
  controllableKinds, lockedReason, roleAllows, sanitizePrefs, sanitizeRoleControls,
  NOTIFICATION_KINDS, NOTIFICATION_PREFS_KEY, NOTIFICATION_TYPES, ROLE_CONTROLS_KEY,
  type NotificationKind, type NotificationPrefs, type RoleControls,
} from "@/lib/notificationTypes";

const BUILT_IN_ROLES = ["manager", "tech", "user"];

/** Personal push settings for everyone, plus the per-role permissions for admins. */
export function NotificationsSettings() {
  const { roles, isAdmin } = useAuth();
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [controls, setControls] = useState<RoleControls>({});
  const [prefs, setPrefs] = useState<NotificationPrefs>({});
  const [roleNames, setRoleNames] = useState<string[]>(BUILT_IN_ROLES);
  const [loaded, setLoaded] = useState(false);
  const sendTest = useServerFn(sendTestPush);

  const refreshStatus = useCallback(async () => {
    try {
      setStatus(await getPushStatus());
    } catch {
      setStatus("unsupported");
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    (async () => {
      const [{ data: setting }] = await Promise.all([
        (supabase as any).from("app_settings").select("value").eq("key", ROLE_CONTROLS_KEY).maybeSingle(),
        loadUserPrefs(),
      ]);
      setControls(sanitizeRoleControls(setting?.value));
      setPrefs(sanitizePrefs(getPref(NOTIFICATION_PREFS_KEY)));
      setLoaded(true);
    })().catch(() => setLoaded(true));
  }, [refreshStatus]);

  useEffect(() => {
    if (!isAdmin) return;
    (supabase as any).from("custom_roles").select("name").order("name").then(({ data }: { data: { name: string }[] | null }) => {
      const custom = (data ?? []).map((r) => r.name).filter((n) => n && n !== "admin" && !BUILT_IN_ROLES.includes(n));
      setRoleNames([...BUILT_IN_ROLES, ...custom]);
    });
  }, [isAdmin]);

  async function toggleDevice(on: boolean) {
    setBusy(true);
    try {
      if (on) {
        const next = await enablePush();
        setStatus(next);
        if (next === "on") toast.success("Notifications are on for this browser");
        else if (next === "blocked") toast.error("Notifications are blocked in your browser settings");
      } else {
        await disablePush(true);
        toast.success("Notifications are off for this browser");
        await refreshStatus();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not change notifications on this device");
      await refreshStatus();
    } finally {
      setBusy(false);
    }
  }

  async function runTest() {
    setBusy(true);
    try {
      const res = await sendTest();
      if (res.sent > 0) toast.success(`Test sent to ${res.sent} of your device${res.sent === 1 ? "" : "s"}`);
      else toast.error(res.failed > 0 ? "The test could not be delivered. Turn notifications off and on again on this device." : "You have no devices with notifications on");
      await refreshStatus();
    } catch {
      toast.error("The test could not be sent");
    } finally {
      setBusy(false);
    }
  }

  function setPref(kind: NotificationKind, on: boolean) {
    setPrefs((p) => ({ ...p, [kind]: on }));
    saveUserPrefs({ [NOTIFICATION_PREFS_KEY]: { [kind]: on } });
  }

  async function setRoleControl(role: string, kind: NotificationKind, on: boolean) {
    const previous = controls;
    const next: RoleControls = { ...controls, [role]: { ...controls[role], [kind]: on } };
    setControls(next);
    const { error } = await (supabase as any)
      .from("app_settings")
      .upsert({ key: ROLE_CONTROLS_KEY, value: next, updated_at: new Date().toISOString() });
    if (error) {
      setControls(previous);
      toast.error("Could not save the role permission");
    }
  }

  const myKinds = controllableKinds(roles, controls);
  const canToggle = status === "on" || status === "off";

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><BellRing className="h-5 w-5" /> This device</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">Push notifications in this browser</p>
              <p className="text-sm text-muted-foreground" role="status">
                {status ? PUSH_STATUS_TEXT[status] : "Checking…"}
              </p>
            </div>
            <Switch
              aria-label="Push notifications in this browser"
              checked={status === "on"}
              disabled={!canToggle || busy}
              onCheckedChange={(v) => void toggleDevice(v)}
            />
          </div>
          <Button variant="outline" size="sm" disabled={status !== "on" || busy} onClick={() => void runTest()}>
            Send test notification
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>What I receive</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            These switches only affect push notifications on your devices. The bell list is shared history and stays the same.
          </p>
          {!loaded ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : myKinds.length === 0 ? (
            <p className="text-sm text-muted-foreground">Your role has no notification types turned on yet. An admin can turn them on.</p>
          ) : (
            <div className="divide-y rounded-md border">
              {myKinds.map((k) => (
                <div key={k} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{NOTIFICATION_TYPES[k].label}</p>
                    <p className="text-xs text-muted-foreground">{NOTIFICATION_TYPES[k].description}</p>
                  </div>
                  <Switch aria-label={NOTIFICATION_TYPES[k].label} checked={prefs[k] !== false} onCheckedChange={(v) => setPref(k, v)} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {isAdmin && (
        <Card>
          <CardHeader><CardTitle>Role permissions</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Off means people with that role do not see the switch and never receive that type. Admins always receive what they
              choose for themselves. Roles other than manager only get notifications about jobs assigned to them.
            </p>
            {roleNames.map((role) => (
              <div key={role} className="rounded-md border">
                <p className="border-b bg-muted/50 px-3 py-2 text-sm font-semibold capitalize">{role}</p>
                <div className="grid sm:grid-cols-2">
                  {NOTIFICATION_KINDS.map((k) => {
                    const reason = lockedReason(role, k);
                    return (
                      <div key={k} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2">
                        <div className="min-w-0">
                          <p className="text-sm">{NOTIFICATION_TYPES[k].label}</p>
                          {reason && (
                            <p className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Lock className="h-3 w-3 shrink-0" aria-hidden="true" /> {reason}
                            </p>
                          )}
                        </div>
                        <Switch
                          aria-label={`${NOTIFICATION_TYPES[k].label} for ${role}`}
                          checked={roleAllows(role, k, controls)}
                          disabled={!!reason || !loaded}
                          onCheckedChange={(v) => void setRoleControl(role, k, v)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
