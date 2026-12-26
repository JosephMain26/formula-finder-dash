CREATE TABLE public.email_purpose_examples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_id uuid REFERENCES public.billing_documents(id) ON DELETE CASCADE,
  ai_suggestion text NOT NULL DEFAULT '',
  final_purpose text NOT NULL,
  items_summary text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_purpose_examples_doc_id_idx ON public.email_purpose_examples (doc_id);
CREATE INDEX email_purpose_examples_created_at_idx ON public.email_purpose_examples (created_at DESC);
GRANT SELECT, INSERT ON public.email_purpose_examples TO authenticated;
GRANT ALL ON public.email_purpose_examples TO service_role;
ALTER TABLE public.email_purpose_examples ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins and managers view purpose examples" ON public.email_purpose_examples
  FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')));
CREATE POLICY "Admins and managers add purpose examples" ON public.email_purpose_examples
  FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')));