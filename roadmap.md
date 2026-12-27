# Supplier invoices: matching, price alerts, inbound email
- [x] Vendor aliases, smarter vendor matching, alias editing and "Merge into…".
- [x] Account matching by printed account number; accounts shown with their number.
- [x] Auto-link invoice lines to products by SKU.
- [x] Price alerts: table, check after each read, list on Expenses, email to admins.
- [x] Product page: cheapest account and best current price.
- [x] Inbound invoice endpoint.
- [ ] Waiting on user: add the INBOUND_INVOICE_SECRET secret, then publish.

# Dependency security
- [x] Apply available dependency scan fixes and verify resolved lockfile versions.
- [x] Run affected tests and check the automatic build; registry dependencies scan clean and official xlsx archive is version 0.20.3.

# Estimates & invoices: sender, map, deposits
- [x] Handle-only line-item reordering and signed attachment photos on the public document link; production build and all 124 tests pass.
- [x] Sender company profiles with per-document snapshot.
- [x] Map of the job address on the document and share page.
- [x] Deposits: request, record, sync with the linked job, carry to invoice.

# Phones, tablets and app stores
- [x] Keep short confirmations compact on phones and refresh the new-customer question with a local, reduced-motion-aware search animation.
- [x] Bottom menu below desktop width, phone-friendly windows, safe areas.
- [x] Installable app: icons, install details, offline page.
- [x] Mobile UX pass: + button (Parse message, New job, New invoice, New estimate), share into the app, chart legends, compact date range, AI sheet, Billing tabs and cards.
- [x] Delete my account, plus public Privacy, Terms, Support and Delete-account pages.
- [ ] Waiting on user: public contact email for the Support/Privacy/Terms pages (set in `src/lib/legal.ts`).
- [ ] Waiting on user: how the store app should relate to this web app (native wrapper, camera, push, haptics, store checklist not started).

# Jobz Track brand and home page
- [x] Brand: fonts, colours, radii, status pills, "Jobz Track" name, replaceable logo placeholder.
- [x] Desktop sidebar; home header, key numbers, Today, Needs attention, Jobs table as widgets with customize mode.
- [x] Saved views per person, team views assigned by admins, technician-only home data.
- [ ] Waiting on user: the real SVG logo (replaces `BrandLogo`), and whether the installed app name "ExpertUS" should also become "Jobz Track".

# Parse message details
- [x] Extract job references and customer names anywhere in messages; map references to PO without duplicating names in notes.
- [x] Prefill editable new-client name, phone and address.
- [x] Verify live parser and both review forms, all 173 tests, clean build and parser deployment.

# Outgoing email domain
- [x] Reapplied sender notifications@noreply.jobztrack.com and logo URL https://platform.jobztrack.com/logo-horizontal.png; display name stays "Jobz Track".
- [x] Set up email infrastructure for noreply.jobztrack.com; DNS verification is pending.
- [ ] Waiting on DNS verification for noreply.jobztrack.com before sending from the new domain can be confirmed.

# Estimate/invoice emails
- [x] Review step before sending (To, Subject, Message, Purpose) with an AI purpose suggestion that learns from reworded sends.
- [x] Client thank-you email after an estimate is approved, editable in Settings.
- [ ] Waiting on user: add {purpose} to the saved custom estimate email in Settings so the purpose appears in it.

# Push notifications
- [x] Types and receive rule, devices table, server keys, sender, worker handlers, Settings → Notifications, role permissions.
- [x] Reminders: in-app channel writes an alert; job times read as New York time.
- [ ] Waiting on user: publish, then turn push on in the published app and send a test (push cannot run in the preview).


# Invoice payments
- [x] Record payment form (view + row), payment list per invoice with delete, amount paid kept by the database.
- [x] Payment status pill, Balance column and status filter; payments and balance on the staff view, client link and print.
- [x] Linked job gets the paid flag and latest payment method. Not done: an amount on the job (jobs have no single "amount paid" field; the job's own payment list drives marketer balances and was left alone).
