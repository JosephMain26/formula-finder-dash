ALTER POLICY "Authenticated can view vendors" ON public.vendors TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')));
ALTER POLICY "Authenticated can insert vendors" ON public.vendors TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')));
ALTER POLICY "Authenticated can update vendors" ON public.vendors TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')));

ALTER POLICY "Public view companies" ON public.companies TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')) OR (select public.has_role((select auth.uid()), 'tech')));
ALTER POLICY "Authenticated create companies" ON public.companies TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')));

ALTER POLICY "Public view installers" ON public.installers TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')) OR (select public.has_role((select auth.uid()), 'tech')));
ALTER POLICY "Authenticated create installers" ON public.installers TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')));

ALTER POLICY "Public view technicians" ON public.technicians TO authenticated USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')));
ALTER POLICY "Authenticated create technicians" ON public.technicians TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')));

ALTER POLICY "Auth view door_centers" ON public.door_centers TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')) OR (select public.has_role((select auth.uid()), 'tech')));

ALTER POLICY "Public view job_types" ON public.job_types TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')) OR (select public.has_role((select auth.uid()), 'tech')));
ALTER POLICY "Authenticated create job_types" ON public.job_types TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')));
ALTER POLICY "Authenticated update job_types" ON public.job_types TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager')));