ALTER TABLE public.billing_items ADD COLUMN IF NOT EXISTS item_name text;
COMMENT ON COLUMN public.billing_items.item_name IS 'Short item name shown as the line title; description holds the details.';