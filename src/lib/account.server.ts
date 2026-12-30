import { supabaseAdmin } from "@/integrations/supabase/client.server";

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

const REMOVE: [table: string, column: string][] = [
  ["mfa_sessions", "user_id"], ["mfa_email_codes", "user_id"], ["mfa_trusted_devices", "user_id"], ["mfa_settings", "user_id"],
  ["mfa_skips", "user_id"], ["push_subscriptions", "user_id"], ["home_views", "user_id"], ["user_preferences", "user_id"],
  ["user_roles", "user_id"], ["profiles", "id"],
];

/** Clears a person's links and personal rows before their login is deleted. Returns what failed, or null. */
export async function purgeUserData(userId: string): Promise<string | null> {
  const admin = supabaseAdmin as any;
  for (const [table, column] of UNLINK) {
    const { error } = await admin.from(table).update({ [column]: null }).eq(column, userId);
    if (error) return `${table}: ${error.message}`;
  }
  for (const [table, column] of REMOVE) {
    const { error } = await admin.from(table).delete().eq(column, userId);
    if (error) return `${table}: ${error.message}`;
  }
  return null;
}
