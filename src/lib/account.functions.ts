import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireMfa } from "@/lib/mfa.middleware";

// Business records stay; only the link to the deleted person is cleared.
const UNLINK: [table: string, column: string][] = [
  ["automations", "created_by"],
  ["billing_documents", "created_by"],
  ["clients", "created_by"],
  ["dispatch_messages", "created_by"],
  ["expense_accounts", "created_by"],
  ["expenses", "created_by"],
  ["invoice_payments", "created_by"],
  ["report_automations", "created_by"],
  ["sender_profiles", "created_by"],
  ["vendors", "created_by"],
  ["messaging_settings", "updated_by"],
  ["pending_invites", "invited_by"],
  ["mfa_skips", "granted_by"],
  ["technicians", "user_id"],
];

/** Permanently deletes the signed-in user's own account. */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireMfa])
  .inputValidator((d: unknown) => z.object({ confirm: z.literal("DELETE") }).parse(d))
  .handler(async ({ context }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const userId = context.userId;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as any;

    // The business must keep at least one admin, or nobody could manage it.
    const { data: myRoles, error: roleErr } = await admin.from("user_roles").select("role").eq("user_id", userId);
    if (roleErr) return { ok: false, error: "We couldn't check your account. Please try again." };
    if ((myRoles ?? []).some((r: { role: string }) => r.role === "admin")) {
      const { count, error: countErr } = await admin
        .from("user_roles")
        .select("user_id", { count: "exact", head: true })
        .eq("role", "admin");
      if (countErr) return { ok: false, error: "We couldn't check your account. Please try again." };
      if ((count ?? 0) <= 1) {
        return { ok: false, error: "You are the only admin. Make another person an admin before deleting your account." };
      }
    }

    for (const [table, column] of UNLINK) {
      const { error } = await admin.from(table).update({ [column]: null }).eq(column, userId);
      if (error) {
        console.error("deleteMyAccount unlink failed", table, error.message);
        return { ok: false, error: "We couldn't delete your account. Please try again or contact support." };
      }
    }

    for (const [table, column] of [["mfa_sessions", "user_id"], ["mfa_email_codes", "user_id"], ["mfa_trusted_devices", "user_id"], ["mfa_settings", "user_id"], ["mfa_skips", "user_id"], ["push_subscriptions", "user_id"], ["home_views", "user_id"], ["user_preferences", "user_id"], ["user_roles", "user_id"], ["profiles", "id"]] as const) {
      const { error } = await admin.from(table).delete().eq(column, userId);
      if (error) {
        console.error("deleteMyAccount cleanup failed", table, error.message);
        return { ok: false, error: "We couldn't delete your account. Please try again or contact support." };
      }
    }

    const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (delErr) {
      console.error("deleteMyAccount auth delete failed", delErr.message);
      return { ok: false, error: "We couldn't delete your account. Please try again or contact support." };
    }
    return { ok: true };
  });
