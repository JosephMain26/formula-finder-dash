CREATE TABLE public.invoice_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.billing_documents(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount > 0),
  method text,
  paid_at date NOT NULL DEFAULT CURRENT_DATE,
  check_no text,
  note text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX invoice_payments_document_id_idx ON public.invoice_payments (document_id, paid_at);

GRANT SELECT, INSERT, DELETE ON public.invoice_payments TO authenticated;
GRANT ALL ON public.invoice_payments TO service_role;

ALTER TABLE public.invoice_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins and managers view invoice payments" ON public.invoice_payments
  FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)) OR (select public.has_role((select auth.uid()), 'manager'::public.app_role)));
CREATE POLICY "Admins and managers create invoice payments" ON public.invoice_payments
  FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role)) OR (select public.has_role((select auth.uid()), 'manager'::public.app_role)));
CREATE POLICY "Admins and managers delete invoice payments" ON public.invoice_payments
  FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)) OR (select public.has_role((select auth.uid()), 'manager'::public.app_role)));

-- Keeps billing_documents.amount_paid in step with the payment list, in the same transaction as the payment.
CREATE FUNCTION public.invoice_payment_apply() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  d record;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT kind, total, amount_paid INTO d FROM public.billing_documents WHERE id = NEW.document_id FOR UPDATE;
    IF NOT FOUND OR d.kind <> 'invoice' THEN
      RAISE EXCEPTION 'Payments can only be recorded on an invoice';
    END IF;
    IF COALESCE(d.amount_paid, 0) + NEW.amount > COALESCE(d.total, 0) + 0.005 THEN
      RAISE EXCEPTION 'The payment is more than the balance due';
    END IF;
    UPDATE public.billing_documents
      SET amount_paid = round(COALESCE(amount_paid, 0) + NEW.amount, 2)
      WHERE id = NEW.document_id;
    RETURN NEW;
  END IF;
  UPDATE public.billing_documents
    SET amount_paid = GREATEST(0, round(COALESCE(amount_paid, 0) - OLD.amount, 2))
    WHERE id = OLD.document_id;
  RETURN OLD;
END;
$$;

CREATE TRIGGER invoice_payments_apply_insert BEFORE INSERT ON public.invoice_payments
  FOR EACH ROW EXECUTE FUNCTION public.invoice_payment_apply();
CREATE TRIGGER invoice_payments_apply_delete AFTER DELETE ON public.invoice_payments
  FOR EACH ROW EXECUTE FUNCTION public.invoice_payment_apply();