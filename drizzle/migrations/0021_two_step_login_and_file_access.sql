CREATE TABLE public.mfa_sessions (session_id uuid PRIMARY KEY, user_id uuid NOT NULL, method text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX mfa_sessions_user_idx ON public.mfa_sessions(user_id);
CREATE TABLE public.mfa_email_codes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, session_id uuid NOT NULL, code_hash text NOT NULL, attempts integer NOT NULL DEFAULT 0, expires_at timestamptz NOT NULL, used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX mfa_email_codes_user_idx ON public.mfa_email_codes(user_id, created_at DESC);
CREATE TABLE public.mfa_trusted_devices (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, token_hash text NOT NULL UNIQUE, user_agent text, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX mfa_trusted_devices_user_idx ON public.mfa_trusted_devices(user_id);
CREATE TABLE public.mfa_settings (user_id uuid PRIMARY KEY, method text NOT NULL DEFAULT 'email' CHECK (method IN ('email','totp')), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.mfa_skips (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, granted_by uuid, created_at timestamptz NOT NULL DEFAULT now(), used_at timestamptz);
CREATE INDEX mfa_skips_user_idx ON public.mfa_skips(user_id);
CREATE TABLE public.login_attempts (email text PRIMARY KEY, failed integer NOT NULL DEFAULT 0, locked_until timestamptz, updated_at timestamptz NOT NULL DEFAULT now());

ALTER TABLE public.mfa_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mfa_email_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mfa_trusted_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mfa_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mfa_skips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mfa_sessions, public.mfa_email_codes, public.mfa_trusted_devices, public.mfa_settings, public.mfa_skips, public.login_attempts FROM anon, authenticated;
GRANT ALL ON public.mfa_sessions, public.mfa_email_codes, public.mfa_trusted_devices, public.mfa_settings, public.mfa_skips, public.login_attempts TO service_role;

-- People signed in right now keep working until they sign in again.
INSERT INTO public.mfa_sessions (session_id, user_id, method) SELECT id, user_id, 'existing' FROM auth.sessions ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.mfa_ok() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.mfa_sessions s
    WHERE s.session_id::text = (auth.jwt() ->> 'session_id') AND s.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.revoke_user_sessions(_user_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.mfa_sessions WHERE user_id = _user_id;
  DELETE FROM public.mfa_trusted_devices WHERE user_id = _user_id;
  DELETE FROM auth.sessions WHERE user_id = _user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.revoke_user_sessions(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_user_sessions(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.tech_assigned_photo(_path text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT length(_path) >= 20 AND position('%' in _path) = 0 AND (
    EXISTS (SELECT 1 FROM public.jobs j WHERE j.tech_name = public.current_user_tech_name() AND j.extra_fields::text LIKE '%' || _path || '%')
    OR EXISTS (SELECT 1 FROM public.billing_documents d JOIN public.jobs j ON j.id = d.job_id
               WHERE j.tech_name = public.current_user_tech_name() AND d.photos::text LIKE '%' || _path || '%')
  );
$$;

DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('CREATE POLICY mfa_required ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.mfa_ok())) WITH CHECK ((SELECT public.mfa_ok()))', t.tablename);
  END LOOP;
END $$;

CREATE POLICY mfa_required ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.mfa_ok())) WITH CHECK ((SELECT public.mfa_ok()));

DROP POLICY "Admins and managers view w9 forms" ON storage.objects;
DROP POLICY "Admins and managers upload own w9 forms" ON storage.objects;
DROP POLICY "Admins and managers update w9 forms" ON storage.objects;
DROP POLICY "Admins and managers delete w9 forms" ON storage.objects;
CREATE POLICY "Admins view w9 forms" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'w9-forms' AND public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins upload own w9 forms" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'w9-forms' AND owner_id = (auth.uid())::text AND public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins update w9 forms" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'w9-forms' AND public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins delete w9 forms" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'w9-forms' AND public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY "Staff or owner view check photos" ON storage.objects;
CREATE POLICY "Staff, owner or assigned tech view check photos" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'check-photos' AND (
    owner_id = (SELECT (auth.uid())::text)
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'manager'::public.app_role)
    OR (public.has_role(auth.uid(), 'tech'::public.app_role) AND public.tech_assigned_photo(name))
  )
);