import { supabase } from "@/integrations/supabase/client";
import type { HomeViewConfig } from "@/lib/homeLayout";

/** A saved home-page view. Team views (is_shared) are made by admins and assigned to users or roles. */
export type HomeView = {
  id: string;
  user_id: string;
  name: string;
  config: unknown;
  is_default: boolean;
  is_shared: boolean;
  assigned_user_ids: string[];
  assigned_roles: string[];
  source_view_id: string | null;
};

const COLUMNS = "id, user_id, name, config, is_default, is_shared, assigned_user_ids, assigned_roles, source_view_id";

export type HomeViews = {
  /** The person's own views. */
  own: HomeView[];
  /** Team views assigned to this person or one of their roles. */
  assigned: HomeView[];
  /** Every team view the person can see (all of them for admins). */
  team: HomeView[];
};

export function splitHomeViews(rows: HomeView[], userId: string, roles: string[]): HomeViews {
  const team = rows.filter((v) => v.is_shared);
  return {
    own: rows.filter((v) => !v.is_shared && v.user_id === userId),
    team,
    assigned: team.filter((v) => v.assigned_user_ids.includes(userId) || v.assigned_roles.some((r) => roles.includes(r))),
  };
}

export async function loadHomeViews(userId: string, roles: string[]): Promise<HomeViews> {
  const { data, error } = await supabase.from("home_views").select(COLUMNS).order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return splitHomeViews((data ?? []) as HomeView[], userId, roles);
}

export async function createHomeView(input: {
  name: string; config: HomeViewConfig; is_shared?: boolean; assigned_user_ids?: string[];
  assigned_roles?: string[]; source_view_id?: string | null;
}): Promise<HomeView> {
  const { data, error } = await supabase.from("home_views").insert({
    name: input.name,
    config: input.config as never,
    is_shared: input.is_shared ?? false,
    assigned_user_ids: input.assigned_user_ids ?? [],
    assigned_roles: input.assigned_roles ?? [],
    source_view_id: input.source_view_id ?? null,
  }).select(COLUMNS).single();
  if (error) throw new Error(error.message);
  return data as HomeView;
}

export async function updateHomeView(
  id: string,
  patch: Partial<{ name: string; config: HomeViewConfig; assigned_user_ids: string[]; assigned_roles: string[] }>,
): Promise<HomeView> {
  const { data, error } = await supabase.from("home_views").update(patch as never).eq("id", id).select(COLUMNS).single();
  if (error) throw new Error(error.message);
  return data as HomeView;
}

export async function deleteHomeView(id: string): Promise<void> {
  const { error } = await supabase.from("home_views").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** Makes one of the person's own views their default, or clears the default with null. */
export async function setDefaultHomeView(userId: string, id: string | null): Promise<void> {
  const cleared = await supabase.from("home_views").update({ is_default: false })
    .eq("user_id", userId).eq("is_shared", false).eq("is_default", true);
  if (cleared.error) throw new Error(cleared.error.message);
  if (!id) return;
  const { error } = await supabase.from("home_views").update({ is_default: true }).eq("id", id).eq("user_id", userId);
  if (error) throw new Error(error.message);
}
