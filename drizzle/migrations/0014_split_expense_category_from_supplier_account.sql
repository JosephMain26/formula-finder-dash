ALTER TABLE public.expense_accounts
  ADD COLUMN kind text NOT NULL DEFAULT 'supplier_account',
  ADD COLUMN vendor_id uuid NULL;
ALTER TABLE public.expense_accounts
  ADD CONSTRAINT expense_accounts_kind_check CHECK (kind IN ('category','supplier_account')),
  ADD CONSTRAINT expense_accounts_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE SET NULL;
ALTER TABLE public.expenses ADD COLUMN category_id uuid NULL;
ALTER TABLE public.expenses
  ADD CONSTRAINT expenses_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.expense_accounts(id) ON DELETE SET NULL;
CREATE INDEX expense_accounts_vendor_id_idx ON public.expense_accounts (vendor_id);
CREATE INDEX expenses_category_id_idx ON public.expenses (category_id);

-- a) categories
UPDATE public.expense_accounts SET kind = 'category'
WHERE name IN ('Parts & Materials','Fuel','Tools & Equipment','Office Supplies','Subcontractors','Vehicle Maintenance','Marketing','Other');

-- b) supplier account -> vendor, by name prefix (vendor matched by name or alias)
UPDATE public.expense_accounts a SET vendor_id = v.id
FROM (VALUES
  ('Amarr - %', 'Amarr'),
  ('THD - %', 'The Home Depot'),
  ('IDN - %', 'IDN-Armstrong''s Inc.'),
  ('Section Stack - %', 'Section Stack'),
  ('Southeast - %', 'Southeast Door Technologies'),
  ('Southeast Access - %', 'Southeast Access Technologies'),
  ('Southern Ideal - %', 'Southern Ideal Door')
) AS m(pat, vname)
JOIN public.vendors v
  ON lower(v.name) = lower(m.vname)
  OR EXISTS (SELECT 1 FROM unnest(v.aliases) al WHERE lower(al) = lower(m.vname))
WHERE a.kind = 'supplier_account' AND a.name LIKE m.pat;

-- c) expenses filed under a category: move it to category_id
UPDATE public.expenses e SET category_id = e.account_id, account_id = NULL
FROM public.expense_accounts a
WHERE a.id = e.account_id AND a.kind = 'category';

-- d) everything else: Parts & Materials, or Tools & Equipment by subject
UPDATE public.expenses e SET category_id = (
  SELECT id FROM public.expense_accounts
  WHERE kind = 'category'
    AND name = CASE WHEN e.subject LIKE 'Tools & Equipment%' THEN 'Tools & Equipment' ELSE 'Parts & Materials' END
  ORDER BY created_at LIMIT 1)
WHERE e.category_id IS NULL;