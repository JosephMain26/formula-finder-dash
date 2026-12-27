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
  FROM public.billing_documents bd
  WHERE bd.id = OLD.document_id AND j.id = bd.job_id AND jsonb_typeof(j.extra_fields->'payments') = 'array';
  RETURN OLD;
END;
$function$;