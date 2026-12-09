ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS aliases text[] NOT NULL DEFAULT '{}';

UPDATE public.vendors
SET aliases = ARRAY['AMARR','Amarr Garage Doors','Amarr / Atlanta Door Center','Atlanta Door Center','Amarr Company']
WHERE lower(name) = 'amarr';

UPDATE public.vendors
SET aliases = ARRAY['IDN-Armstrong''s Inc.','IDN Armstrong','Armstrong''s Inc']
WHERE lower(name) = 'idn';

ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS source text;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS source_message_id text;
CREATE UNIQUE INDEX IF NOT EXISTS expenses_source_message_id_key
  ON public.expenses (source_message_id) WHERE source_message_id IS NOT NULL;

CREATE TABLE public.price_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
  line_item_id uuid REFERENCES public.expense_line_items(id) ON DELETE SET NULL,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  account_id uuid REFERENCES public.expense_accounts(id) ON DELETE SET NULL,
  previous_unit_price numeric NOT NULL,
  new_unit_price numeric NOT NULL,
  previous_expense_id uuid REFERENCES public.expenses(id) ON DELETE SET NULL,
  previous_account_id uuid REFERENCES public.expense_accounts(id) ON DELETE SET NULL,
  previous_invoice_date date,
  pct_change numeric,
  cheapest_unit_price numeric,
  cheapest_account_id uuid REFERENCES public.expense_accounts(id) ON DELETE SET NULL,
  seen boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX price_alerts_expense_id_idx ON public.price_alerts (expense_id);
CREATE INDEX price_alerts_product_id_idx ON public.price_alerts (product_id);
CREATE INDEX price_alerts_line_item_id_idx ON public.price_alerts (line_item_id);
CREATE INDEX price_alerts_previous_expense_id_idx ON public.price_alerts (previous_expense_id);
CREATE INDEX price_alerts_vendor_id_idx ON public.price_alerts (vendor_id);
CREATE INDEX price_alerts_account_id_idx ON public.price_alerts (account_id);
CREATE INDEX price_alerts_previous_account_id_idx ON public.price_alerts (previous_account_id);
CREATE INDEX price_alerts_cheapest_account_id_idx ON public.price_alerts (cheapest_account_id);
CREATE INDEX price_alerts_unseen_idx ON public.price_alerts (created_at DESC) WHERE NOT seen;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.price_alerts TO authenticated;
GRANT ALL ON public.price_alerts TO service_role;

ALTER TABLE public.price_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins and managers view price alerts" ON public.price_alerts
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role));
CREATE POLICY "Admins and managers insert price alerts" ON public.price_alerts
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role));
CREATE POLICY "Admins and managers update price alerts" ON public.price_alerts
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role));
CREATE POLICY "Admins and managers delete price alerts" ON public.price_alerts
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role));