ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS sku TEXT,
  ADD COLUMN IF NOT EXISTS photo_path TEXT;

CREATE INDEX IF NOT EXISTS products_sku_idx ON public.products (sku) WHERE sku IS NOT NULL;

ALTER TABLE public.product_categories
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.product_categories(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS product_categories_parent_id_idx ON public.product_categories (parent_id);

-- Storage RLS policies for product-photos bucket
CREATE POLICY "Staff view product photos"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'product-photos'
    AND (
      (select public.has_role((select auth.uid()), 'admin'))
      OR (select public.has_role((select auth.uid()), 'manager'))
      OR (select public.has_role((select auth.uid()), 'tech'))
    )
  );

CREATE POLICY "Admins and managers upload product photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'product-photos'
    AND owner_id = (select auth.uid())::text
    AND (
      (select public.has_role((select auth.uid()), 'admin'))
      OR (select public.has_role((select auth.uid()), 'manager'))
    )
  );

CREATE POLICY "Admins and managers update product photos"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'product-photos'
    AND (
      (select public.has_role((select auth.uid()), 'admin'))
      OR (select public.has_role((select auth.uid()), 'manager'))
    )
  )
  WITH CHECK (
    bucket_id = 'product-photos'
    AND (
      (select public.has_role((select auth.uid()), 'admin'))
      OR (select public.has_role((select auth.uid()), 'manager'))
    )
  );

CREATE POLICY "Admins and managers delete product photos"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'product-photos'
    AND (
      (select public.has_role((select auth.uid()), 'admin'))
      OR (select public.has_role((select auth.uid()), 'manager'))
    )
  );