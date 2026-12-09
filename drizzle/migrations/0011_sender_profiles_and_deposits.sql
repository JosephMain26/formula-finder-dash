CREATE TABLE public.sender_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  email text,
  address text,
  website text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sender_profiles TO authenticated;
GRANT ALL ON public.sender_profiles TO service_role;

ALTER TABLE public.sender_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins and managers view sender profiles" ON public.sender_profiles
  FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)) OR (select public.has_role((select auth.uid()), 'manager'::public.app_role)));
CREATE POLICY "Admins and managers create sender profiles" ON public.sender_profiles
  FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role)) OR (select public.has_role((select auth.uid()), 'manager'::public.app_role)));
CREATE POLICY "Admins and managers update sender profiles" ON public.sender_profiles
  FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)) OR (select public.has_role((select auth.uid()), 'manager'::public.app_role)))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role)) OR (select public.has_role((select auth.uid()), 'manager'::public.app_role)));
CREATE POLICY "Admins and managers delete sender profiles" ON public.sender_profiles
  FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)) OR (select public.has_role((select auth.uid()), 'manager'::public.app_role)));

CREATE TRIGGER update_sender_profiles_updated_at
  BEFORE UPDATE ON public.sender_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.billing_documents
  ADD COLUMN sender_profile_id uuid REFERENCES public.sender_profiles(id) ON DELETE SET NULL,
  ADD COLUMN sender_name text,
  ADD COLUMN sender_phone text,
  ADD COLUMN sender_email text,
  ADD COLUMN sender_address text,
  ADD COLUMN sender_website text,
  ADD COLUMN deposit_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN deposit_type text NOT NULL DEFAULT 'percent',
  ADD COLUMN deposit_value numeric NOT NULL DEFAULT 50,
  ADD COLUMN deposit_paid boolean NOT NULL DEFAULT false,
  ADD COLUMN deposit_paid_at date,
  ADD COLUMN deposit_payment_method text;

ALTER TABLE public.billing_documents
  ADD CONSTRAINT billing_documents_deposit_type_check CHECK (deposit_type IN ('percent','amount'));

CREATE INDEX billing_documents_sender_profile_id_idx ON public.billing_documents (sender_profile_id);