CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT push_subscriptions_endpoint_https CHECK (endpoint LIKE 'https://%')
);
CREATE INDEX push_subscriptions_user_id_idx ON public.push_subscriptions (user_id);
GRANT SELECT, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own push devices" ON public.push_subscriptions
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Users remove own push devices" ON public.push_subscriptions
  FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- Push signing keys: service role only (RLS on, no policies, no grants to app users).
CREATE TABLE public.push_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  public_key text NOT NULL,
  private_jwk jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.push_config FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.push_config TO service_role;
ALTER TABLE public.push_config ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.app_alerts ADD COLUMN kind text;
ALTER TABLE public.app_alerts ADD COLUMN pushed_at timestamptz;
UPDATE public.app_alerts SET pushed_at = now() WHERE pushed_at IS NULL;
CREATE INDEX app_alerts_unpushed_idx ON public.app_alerts (created_at) WHERE pushed_at IS NULL;