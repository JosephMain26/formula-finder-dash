# Smarter Estimates & Invoices page

## What you'll get
1. **New Billing page layout** with three tabs: Documents, Products, Clients-on-the-fly built into the editor.
2. **"Tell me what to do" box** at the top: write in plain words (e.g. "Estimate for John Smith, 2 springs and labor 1 hour, 10% off") and the app builds the estimate/invoice draft for you to review.
   - If a line matches a saved product, it asks: **Use saved item** or **Add as new**.
   - After saving, for every new item it asks: **Save this item for next time?**
3. **Products section**: add, edit, delete items with name, **SKU #**, price, unit, description, **photo**, **category and sub-category**. Search by name/SKU; tapping an item opens it in a sliding side card.
4. **Add a client from inside the estimate/invoice** (quick "New client" form, saved to your Clients list).
5. **Share after creating**: Send by email, Copy secure link, Download PDF.
6. **Secure client link**: shows only that one document, with an **Approve estimate** button — full name + drawn signature (IP, date/time, device already recorded today).
7. **When a client approves**: you get an email and an alert in the bell.

## Already exists (reused, not rebuilt)
Billing page, editor, signature page, product catalog with categories, discounts, convert to invoice, PDF/print view.

## Needs from you
- Approval emails require your verified sending domain (already set up for reports); notification goes to the admin account email.

## Technical details
- Migration: `products` add `sku text`, `photo_path text`; `product_categories` add `parent_id uuid` (sub-categories) + index. New private bucket `product-photos` (images, compressed to 180KB) with admin/manager policies.
- `src/lib/billingAi.functions.ts`: server fn using AI Gateway (default model, streamed) returning JSON {client, kind, items[{description, qty, unit_price, matched_product_id?}], discounts}; matching candidates = products list passed in prompt plus a simple name/SKU fuzzy pre-match.
- UI: `src/routes/billing.tsx` tabs; `ProductsPanel.tsx` (search, category tree, Sheet card); `SmartCreateBox.tsx`; quick-client dialog in `DocumentEditorDialog.tsx`; `ShareDocumentDialog.tsx`.
- Sign route: on approval, insert `app_alerts` row and enqueue app email `estimate-approved` (new template) via service role in the existing sign server function.
- Settings' ProductCatalogManager kept, pointing to the same data.
