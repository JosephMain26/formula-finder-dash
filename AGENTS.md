# Project rules

- Technician report values are calculated in `src/lib/techReport.ts` and shared by previews, PDFs, and email; keep optional report columns and summaries in its registries so templates use the same values.
- Messaging/dispatch lives in `src/lib/dispatch.functions.ts`, `src/lib/messaging.functions.ts`, `dispatch_messages`, and `messaging_settings`; outbound sends and `/api/public/twilio/inbound` signature checks read `messaging_settings` first and fall back to env secrets.
- Keep tax IDs and W9 mailing details in admin/manager-only `w9_details`, never in broadly readable contact records; all three contact forms share W9 review and empty-field merging.
- Product purchase costs and supplier invoices come from `product_cost_by_account` / `expense_line_items` and are queried only when `isAdmin || isManager`; never add them to billing documents or `getPublicDocument`, so clients and technicians cannot see them.
- Line-item product photos are stored as `billing_items.photo_path` in the private `product-photos` bucket; staff views sign them with `ProductPhotoThumb`, the public sign page only gets short-lived URLs from `getPublicDocument`.
