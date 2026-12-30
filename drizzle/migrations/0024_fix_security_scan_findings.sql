ALTER FUNCTION public.enqueue_email(text, jsonb) SET search_path = public, pgmq;
ALTER FUNCTION public.delete_email(text, bigint) SET search_path = public, pgmq;
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = public, pgmq;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb) SET search_path = public, pgmq;

-- jobs: staff with a role, or the signed-out technician upload page
DROP POLICY "Anyone can create jobs" ON public.jobs;
CREATE POLICY "Staff create jobs" ON public.jobs FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
  OR public.has_role((SELECT auth.uid()), 'manager'::public.app_role)
  OR public.has_role((SELECT auth.uid()), 'user'::public.app_role)
  OR public.has_role((SELECT auth.uid()), 'tech'::public.app_role)));
CREATE POLICY "Upload page creates pending jobs" ON public.jobs FOR INSERT TO anon
WITH CHECK (tech_name IS NOT NULL AND created_by = 'remote_link:' || tech_name AND status = 'Pending');

-- app_settings: staff read all; signed-out upload page reads only what it needs
DROP POLICY "Public view settings" ON public.app_settings;
CREATE POLICY "Staff view settings" ON public.app_settings FOR SELECT TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
  OR public.has_role((SELECT auth.uid()), 'manager'::public.app_role)
  OR public.has_role((SELECT auth.uid()), 'user'::public.app_role)
  OR public.has_role((SELECT auth.uid()), 'tech'::public.app_role)));
CREATE POLICY "Upload page views form settings" ON public.app_settings FOR SELECT TO anon
USING (key IN ('payment_methods', 'payment_options', 'job_form_schema', 'ai_training'));

-- message_templates
DROP POLICY "Authenticated view templates" ON public.message_templates;
CREATE POLICY "Staff view templates" ON public.message_templates FOR SELECT TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'user'::public.app_role)
  OR public.has_role((SELECT auth.uid()), 'tech'::public.app_role)));

-- automation_runs
DROP POLICY "Authenticated log automation runs" ON public.automation_runs;
CREATE POLICY "Staff log automation runs" ON public.automation_runs FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
  OR public.has_role((SELECT auth.uid()), 'manager'::public.app_role)
  OR public.has_role((SELECT auth.uid()), 'user'::public.app_role)
  OR public.has_role((SELECT auth.uid()), 'tech'::public.app_role)));

-- expense-files: uploads belong to the uploader
DROP POLICY "Authenticated can upload expense files" ON storage.objects;
CREATE POLICY "Authenticated can upload expense files" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'expense-files' AND owner_id = (SELECT auth.uid()::text));