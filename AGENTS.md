# Project rules

- Technician report values are calculated in `src/lib/techReport.ts` and shared by previews, PDFs, and email; keep optional report columns and summaries in its registries so templates use the same values.
- Messaging/dispatch lives in `src/lib/dispatch.functions.ts`, `src/lib/messaging.functions.ts`, `dispatch_messages`, and `messaging_settings`; outbound sends and `/api/public/twilio/inbound` signature checks read `messaging_settings` first and fall back to env secrets.
- Keep tax IDs and W9 mailing details in admin/manager-only `w9_details`, never in broadly readable contact records; all three contact forms share W9 review and empty-field merging.
- Product purchase costs and supplier invoices come from `product_cost_by_account` / `expense_line_items` and are queried only when `isAdmin || isManager`; never add them to billing documents or `getPublicDocument`, so clients and technicians cannot see them.
- Line-item product photos are stored as `billing_items.photo_path` in the private `product-photos` bucket; staff views sign them with `ProductPhotoThumb`, the public sign page only gets short-lived URLs from `getPublicDocument`.
- Supplier-invoice reading lives in `src/lib/expenseParse.server.ts` (`processExpense` = AI read + price-alert check + admin email) and is shared by `parseExpense` and `/api/public/inbound-invoice`; keep it session-free so the service-role path keeps working.
- Vendor, account-number and SKU matching rules live in the pure `src/lib/expenseMatch.ts` (tested); change matching there, not inline.
- `expense_accounts.kind` separates categories (`expenses.category_id`) from supplier accounts (`expenses.account_id`, linked to a vendor); never store a category in `account_id`, and embed with the explicit FK names (`expense_accounts!expenses_account_id_fkey`) because two FKs make a bare embed ambiguous.
- Queue every app email through `queueAppEmail` in `src/lib/emailQueue.server.ts`: the email service rejects sends without an idempotency key, a text body and the recipient's unsubscribe token.
- `price_alerts` is cost data: admin/manager-only RLS, emailed only to the owner address, never written to `app_alerts` or client-facing output.
- Install `xlsx` from the official versioned SheetJS archive and retain its integrity in `bun.lock`; patched releases are not published to the npm registry.
- Deposit amounts, paid state and balances on estimates/invoices come from `computeDeposit` / `depositSummary` in `src/lib/deposit.ts` (tested); a deposit on the linked job counts as paid, and `recordDeposit` in `src/lib/billing.ts` writes both the document and the job.
- Documents store a snapshot of the sender company (`sender_*`), separate from the partner `companies` table; render it with `SenderHeader` and never read `sender_profiles` on the public sign page.
- Job ↔ estimate/invoice mapping (job → document fields and line items, "total equals job price", document → new-job prefill) lives in the pure `src/lib/jobDocLink.ts` (tested); AI line suggestions (`draftJobLineItems`) always pass through `buildJobLines`, so catalog prices and the single-line fallback never depend on the model.
