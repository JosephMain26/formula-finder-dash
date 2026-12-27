import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "admin" | "manager" | "user" | string;

type AuthCtx = {
  user: User | null;
  session: Session | null;
  role: AppRole | null;
  roles: AppRole[];
  displayName: string | null;
  permissions: Set<string>;
  isAdmin: boolean;
  isManager: boolean;
  /**
   * Whether the user can see other users' jobs across the app.
   * True for admins, anyone with `jobs.view_all` (or legacy `databoard.view_all`),
   * or when the global `data_visibility.shareAcrossUsers` setting is enabled.
   */
  canViewAll: boolean;
  can: (key: string) => boolean;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshRole: () => Promise<void>;
};

function deriveDisplayName(u: User | null, profileName?: string | null): string | null {
  if (!u) return null;
  if (profileName && profileName.trim()) return profileName.trim();
  const meta: any = u.user_metadata || {};
  const fromMeta = meta.full_name || meta.name;
  if (fromMeta && String(fromMeta).trim()) return String(fromMeta).trim();
  const email = u.email || "";
  const local = email.split("@")[0] || "";
  if (!local) return null;
  return local.charAt(0).toUpperCase() + local.slice(1);
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [profileName, setProfileName] = useState<string | null>(null);
  const [shareAcrossUsers, setShareAcrossUsers] = useState(false);
  const [loading, setLoading] = useState(true);

  async function loadRoleAndPerms(userId: string) {
    const [{ data: roleRows }, { data: profileRow }, { data: visRow }] = await Promise.all([
      (supabase as any).from("user_roles").select("role").eq("user_id", userId),
      (supabase as any).from("profiles").select("display_name").eq("id", userId).maybeSingle(),
      (supabase as any).from("app_settings").select("value").eq("key", "data_visibility").maybeSingle(),
    ]);

    setProfileName(profileRow?.display_name ?? null);
    setShareAcrossUsers(Boolean(visRow?.value?.shareAcrossUsers));

    const userRoles: AppRole[] = (roleRows || []).map((r: any) => r.role as AppRole);
    if (userRoles.length === 0) userRoles.push("user");
    setRoles(userRoles);

    // Priority for primary role display
    if (userRoles.includes("admin")) setRole("admin");
    else if (userRoles.includes("manager")) setRole("manager");
    else setRole(userRoles[0] || "user");

    // Load permissions for these roles
    if (userRoles.includes("admin")) {
      const { data: allPerms } = await (supabase as any).from("permissions").select("key");
      const set = new Set<string>((allPerms || []).map((p: any) => p.key));
      setPermissions(set);
    } else {
      const { data: rp } = await (supabase as any)
        .from("role_permissions")
        .select("permission_key")
        .in("role_name", userRoles);
      setPermissions(new Set<string>((rp || []).map((r: any) => r.permission_key)));
    }
  }

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        setTimeout(() => loadRoleAndPerms(sess.user.id), 0);
      } else {
        setRole(null);
        setRoles([]);
        setPermissions(new Set());
        setProfileName(null);
      }
    });

    supabase.auth.getSession().then(({ data: { session: sess } }) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) loadRoleAndPerms(sess.user.id).finally(() => setLoading(false));
      else {
        setLoading(false);
        // Nobody is signed in on this browser (expired or closed session): it must not keep receiving pushes.
        void import("@/lib/pushClient").then((m) => m.disablePush(false)).catch(() => undefined);
      }
    });

    // "Remember me" off → sign out when tab closes
    const handleUnload = () => {
      if (typeof window !== "undefined" && sessionStorage.getItem("lovable.ephemeral") === "1") {
        try {
          supabase.auth.signOut();
        } catch {
          // ignore
        }
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("beforeunload", handleUnload);
    }

    return () => {
      sub.subscription.unsubscribe();
      if (typeof window !== "undefined") {
        window.removeEventListener("beforeunload", handleUnload);
      }
    };
  }, []);

  async function signOut() {
    // Stop push on this device while the session can still remove it from the account.
    try {
      await (await import("@/lib/pushClient")).disablePushBeforeSignOut();
    } catch {
      // Push is optional.
    }
    await supabase.auth.signOut();
    setRole(null);
    setRoles([]);
    setPermissions(new Set());
    setProfileName(null);
    try {
      const m = await import("@/lib/userPrefs");
      m.resetUserPrefsCache();
    } catch {}
  }

  async function refreshRole() {
    if (user) await loadRoleAndPerms(user.id);
  }

  const isAdmin = role === "admin" || roles.includes("admin");

  function can(key: string) {
    if (isAdmin) return true;
    return permissions.has(key);
  }

  const canViewAll =
    isAdmin ||
    shareAcrossUsers ||
    permissions.has("jobs.view_all") ||
    permissions.has("databoard.view_all");

  return (
    <Ctx.Provider
      value={{
        user,
        session,
        role,
        roles,
        displayName: deriveDisplayName(user, profileName),
        permissions,
        isAdmin,
        isManager: isAdmin || roles.includes("manager"),
        canViewAll,
        can,
        loading,
        signOut,
        refreshRole,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be inside AuthProvider");
  return ctx;
}
