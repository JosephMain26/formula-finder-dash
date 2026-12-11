CREATE OR REPLACE VIEW public.product_cost_by_account
WITH (security_invoker = on)
AS
WITH purchases AS (
  SELECT
    l.product_id,
    e.account_id,
    ea.name AS account_name,
    v.name AS vendor_name,
    l.unit_price,
    e.invoice_date,
    ROW_NUMBER() OVER (
      PARTITION BY l.product_id, e.account_id
      ORDER BY e.invoice_date DESC NULLS LAST, e.created_at DESC, l.id DESC
    ) AS purchase_rank
  FROM public.expense_line_items AS l
  JOIN public.expenses AS e ON e.id = l.expense_id
  LEFT JOIN public.expense_accounts AS ea ON ea.id = e.account_id
  LEFT JOIN public.vendors AS v ON v.id = e.vendor_id
  WHERE l.product_id IS NOT NULL
    AND l.unit_price > 0
    AND l.quantity > 0
)
SELECT
  p.product_id,
  p.account_id,
  p.account_name,
  latest.vendor_name,
  latest.unit_price AS last_cost,
  MIN(p.unit_price) AS low_cost,
  MAX(p.unit_price) AS high_cost,
  COUNT(*) AS times_bought,
  MAX(p.invoice_date) AS last_purchase_date
FROM purchases AS p
JOIN purchases AS latest
  ON latest.product_id = p.product_id
  AND latest.account_id IS NOT DISTINCT FROM p.account_id
  AND latest.purchase_rank = 1
GROUP BY
  p.product_id,
  p.account_id,
  p.account_name,
  latest.vendor_name,
  latest.unit_price;

GRANT SELECT ON public.product_cost_by_account TO authenticated;