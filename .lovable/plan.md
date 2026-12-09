# Products page redesign

## What you'll get
- **Products gets its own organized page** inside Estimates & Invoices, with search, a category filter, and a clean list that shows each product's photo (or an empty-photo box), name, SKU #, client price, and **last purchased** date.
- **Categories move to a separate page**, where you can add, rename and delete categories and sub-categories. The Products page only lets you pick from them.
- **Clicking a product opens a sliding card** with:
  - A large photo area with an empty-photo box when there's no picture, plus Add, Replace and Delete photo buttons
  - Name, SKU #, unit, client price, category, and description, with Save and Delete
  - "My cost (by account)", as built in the previous step (admins and managers only)
  - **Recent invoices**: your latest supplier invoices for this product, showing date, vendor, invoice #, quantity, and the cost you paid (admins and managers only)
- **Clicking an invoice opens a popup**: the scanned invoice is on one side and the invoice details on the other. This reuses the invoice viewer you already have under Expenses, so it works the same way there.
- **Product photos on estimates and invoices**: when you add a saved product to an estimate or invoice, its photo comes with it. The photo appears beside the item on the estimate or invoice view, the client's approval link, and the printed or PDF copy. Purchase costs never appear on anything the client sees.

## Build order
1. Commit the purchase-cost step that's already finished and checked.
2. Products page: a new list with last-purchased dates, and categories moved to their own page.
3. Product sliding card: a photo area with add/replace/delete, edit fields, costs, and recent invoices.
4. Invoice popup from the sliding card, reusing the existing invoice viewer.
5. Product photos on estimates and invoices.
6. Check it in the browser: open a product, change its photo, open a recent invoice, add the product to an estimate and see its photo on the client link, and confirm technicians don't see costs or invoices.

## Technical details
- Navigation: the Billing tabs become Estimates, Invoices, Products and Categories. The category management code moves out of the dialog in `ProductsPanel.tsx` into a new `CategoriesPanel.tsx`.
- Last purchased: use the latest `last_purchase_date` from `product_cost_by_account` for each product. Only admins and managers query it.
- Recent invoices: an admin/manager query on `expense_line_items` filtered by `product_id`, joined to the expense, vendor and account. It is ordered by invoice date and limited to 10. Clicking a row opens the existing `ExpenseDialog` (split view with the scan and editable details).
- Product photo delete only clears `photo_path` when you save. It doesn't remove files that other estimates may still use.
- Estimate photos: an additive nullable `photo_path` column on `billing_items`. It is copied from the product in `addFromCatalog` and in the AI draft catalog match. Photos stay in the private product-photos bucket. Staff views use signed URLs. The public `/sign/$token` page gets short-lived signed URLs created by `getPublicDocument`, only for photos on that document's items.
- No existing data is changed. Old line items simply have no photo.
