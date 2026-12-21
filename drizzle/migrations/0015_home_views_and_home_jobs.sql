CREATE TABLE public.home_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_default boolean NOT NULL DEFAULT false,
  is_shared boolean NOT NULL DEFAULT false,
  assigned_user_ids uuid[] NOT NULL DEFAULT '{}',
  assigned_roles text[] NOT NULL DEFAULT '{}',
  source_view_id uuid REFERENCES public.home_views(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX home_views_user_id_idx ON public.home_views (user_id, created_at);
CREATE INDEX home_views_source_view_id_idx ON public.home_views (source_view_id);
CREATE UNIQUE INDEX home_views_one_default_idx ON public.home_views (user_id) WHERE is_default AND NOT is_shared;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.home_views TO authenticated;
GRANT ALL ON public.home_views TO service_role;

ALTER TABLE public.home_views ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View own, assigned or all home views" ON public.home_views
FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (
    is_shared AND (
      (SELECT auth.uid()) = ANY (assigned_user_ids)
      OR assigned_roles && (
        SELECT COALESCE(
          NULLIF(ARRAY(SELECT ur.role::text FROM public.user_roles ur WHERE ur.user_id = (SELECT auth.uid())), '{}'::text[]),
          ARRAY['user']::text[]
        )
      )
    )
  )
);

CREATE POLICY "Create own home views, admins create team views" ON public.home_views
FOR INSERT TO authenticated
WITH CHECK (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (user_id = (SELECT auth.uid()) AND NOT is_shared)
);

CREATE POLICY "Update own home views, admins update all" ON public.home_views
FOR UPDATE TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
)
WITH CHECK (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (user_id = (SELECT auth.uid()) AND NOT is_shared)
);

CREATE POLICY "Delete own home views, admins delete all" ON public.home_views
FOR DELETE TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);

CREATE TRIGGER home_views_set_updated_at
BEFORE UPDATE ON public.home_views
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Jobs for the home page. Runs with the caller's own access, and additionally limits
-- technicians (who are not also admin or manager) to the jobs assigned to them.
CREATE OR REPLACE FUNCTION public.home_jobs()
RETURNS SETOF public.jobs
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT j.*
  FROM public.jobs j
  WHERE
    NOT (
      (SELECT public.has_role((SELECT auth.uid()), 'tech'::public.app_role))
      AND NOT (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
      AND NOT (SELECT public.has_role((SELECT auth.uid()), 'manager'::public.app_role))
    )
    OR j.tech_name = (SELECT public.current_user_tech_name());
$$;

REVOKE EXECUTE ON FUNCTION public.home_jobs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.home_jobs() TO authenticated, service_role;