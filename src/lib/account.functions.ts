import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireMfa } from "@/lib/mfa.middleware";
import { purgeUserData } from "./account.server";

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

    const failed = await purgeUserData(userId);
    if (failed) {
      console.error("deleteMyAccount cleanup failed", failed);
      return { ok: false, error: "We couldn't delete your account. Please try again or contact support." };
    }

    const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (delErr) {
      console.error("deleteMyAccount auth delete failed", delErr.message);
      return { ok: false, error: "We couldn't delete your account. Please try again or contact support." };
    }
    return { ok: true };
  });
