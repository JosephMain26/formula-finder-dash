ALTER TABLE public.invoice_payments ADD COLUMN collected_by_name text;

UPDATE public.invoice_payments p
SET collected_by_name = COALESCE(NULLIF(trim(pr.display_name), ''), NULLIF(trim(concat_ws(' ', pr.first_name, pr.last_name)), ''), pr.email)
FROM public.profiles pr WHERE pr.id = p.created_by;

CREATE OR REPLACE FUNCTION public.can_record_invoice_payment(_doc uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'manager'::public.app_role)
    OR EXISTS (
      SELECT 1 FROM public.billing_documents d
      JOIN public.jobs j ON j.id = d.job_id
      WHERE d.id = _doc AND d.kind = 'invoice'
        AND j.tech_name IS NOT NULL AND j.tech_name = public.current_user_tech_name()
    );
$$;
REVOKE ALL ON FUNCTION public.can_record_invoice_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_record_invoice_payment(uuid) TO authenticated;

DROP POLICY "Admins and managers create invoice payments" ON public.invoice_payments;
CREATE POLICY "Staff and assigned technicians create invoice payments" ON public.invoice_payments
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.can_record_invoice_payment(document_id)) AND created_by = (SELECT auth.uid()));

DROP POLICY "Admins and managers view invoice payments" ON public.invoice_payments;
CREATE POLICY "Staff and assigned technicians view invoice payments" ON public.invoice_payments
  FOR SELECT TO authenticated
  USING ((SELECT public.can_record_invoice_payment(document_id)));

CREATE OR REPLACE FUNCTION public.invoice_payment_apply()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  d record;
  office boolean;
  tech text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT kind, total, amount_paid, job_id INTO d FROM public.billing_documents WHERE id = NEW.document_id FOR UPDATE;
    IF NOT FOUND OR d.kind <> 'invoice' THEN
      RAISE EXCEPTION 'Payments can only be recorded on an invoice';
    END IF;
    IF COALESCE(d.amount_paid, 0) + NEW.amount > COALESCE(d.total, 0) + 0.005 THEN
      RAISE EXCEPTION 'The payment is more than the balance due';
    END IF;
    NEW.created_by := COALESCE(auth.uid(), NEW.created_by);
    SELECT t.tech_name INTO tech FROM public.technicians t WHERE t.user_id = NEW.created_by LIMIT 1;
    office := tech IS NULL
      OR public.has_role(NEW.created_by, 'admin'::public.app_role)
      OR public.has_role(NEW.created_by, 'manager'::public.app_role);
    SELECT COALESCE(NULLIF(trim(pr.display_name), ''), NULLIF(trim(concat_ws(' ', pr.first_name, pr.last_name)), ''), tech, pr.email)
      INTO NEW.collected_by_name FROM public.profiles pr WHERE pr.id = NEW.created_by;
    NEW.collected_by_name := COALESCE(NEW.collected_by_name, tech);
    UPDATE public.billing_documents
      SET amount_paid = round(COALESCE(amount_paid, 0) + NEW.amount, 2)
      WHERE id = NEW.document_id;
    IF d.job_id IS NOT NULL THEN
      UPDATE public.jobs
      SET extra_fields = jsonb_set(
        COALESCE(extra_fields, '{}'::jsonb), '{payments}',
        (CASE WHEN jsonb_typeof(extra_fields->'payments') = 'array' THEN extra_fields->'payments' ELSE '[]'::jsonb END)
        || jsonb_build_object(
          'id', NEW.id::text, 'amount', NEW.amount,
          'recipient', CASE WHEN office THEN 'Office' ELSE 'Tech' END,
          'method', COALESCE(NEW.method, ''), 'check_no', NEW.check_no,
          'date', NEW.paid_at::text, 'collected_by', NEW.collected_by_name))
      WHERE id = d.job_id;
    END IF;
    RETURN NEW;
  END IF;
  UPDATE public.billing_documents
    SET amount_paid = GREATEST(0, round(COALESCE(amount_paid, 0) - OLD.amount, 2))
    WHERE id = OLD.document_id;
  UPDATE public.jobs j
  SET extra_fields = jsonb_set(j.extra_fields, '{payments}', COALESCE(
    (SELECT jsonb_agg(e) FROM jsonb_array_elements(j.extra_fields->'payments') e WHERE e->>'id' IS DISTINCT FROM OLD.id::text),
    '[]'::jsonb))
  FROM public.billing_documents d
  WHERE d.id = OLD.document_id AND j.id = d.job_id AND jsonb_typeof(j.extra_fields->'payments') = 'array';
  RETURN OLD;
END;
$function$;
REVOKE ALL ON FUNCTION public.invoice_payment_apply() FROM PUBLIC, anon, authenticated;