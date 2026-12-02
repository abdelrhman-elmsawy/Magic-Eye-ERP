# Phase 14 — Windows desktop acceptance runbook

Use a disposable Windows profile and synthetic shop data. Do not copy production credentials or run destructive acceptance against a live database.

## Environment record

| Field | Value |
|---|---|
| Application version / commit | |
| Installer or portable build | |
| Windows edition and build | |
| Test profile / userData path | |
| Display resolution and scaling | |
| Windows display language | |
| ERP language | |
| Test role and active branch | |
| Receipt printer model / driver | |
| Receipt paper width | |
| Test date and tester | |

## A. Fresh install and first launch

- [ ] Install the NSIS package into a disposable Windows profile.
- [ ] Confirm the first-run administrator dialog appears only after the backend is ready.
- [ ] Save the generated username/password before dismissing the dialog.
- [ ] Sign in successfully with those credentials.
- [ ] Confirm no password or token is written to desktop logs.
- [ ] Confirm the new database contains no sample shop transactions or local seed data.
- [ ] Confirm the JWT secret exists only in the per-user data directory and is not included in the package.
- [ ] Close and relaunch the application; confirm the first-run dialog does not reappear.

## B. Upgrade-over-existing-data

- [ ] Create synthetic products, customers, suppliers, sales, purchases, installments, settings, and users.
- [ ] Record row counts and a small set of stable record IDs before the upgrade.
- [ ] Install the new version over the disposable prior installation.
- [ ] Confirm the database path is unchanged and the existing JWT secret is reused.
- [ ] Confirm records, user credentials, roles, active branch, and settings remain intact.
- [ ] Confirm no first-run credentials are generated or displayed for the existing database.
- [ ] Confirm the application starts and can perform one controlled test transaction.

## C. Backup and recovery rehearsal

- [ ] Trigger an owner-authorized backup and confirm a new file appears in the canonical backup directory.
- [ ] Confirm backup inventory lists the same file and does not expose unrelated filesystem paths.
- [ ] Open a copy of the backup with SQLite and run PRAGMA integrity_check.
- [ ] Close the application and copy the backup to a separate disposable recovery directory.
- [ ] Point a separate disposable test profile at the recovery copy; do not overwrite the active database.
- [ ] Sign in and verify selected synthetic records and settings.
- [ ] Record the Windows account, target directory, file permissions/ACL behavior, and any access-denied errors.

## D. File selection and logo settings

- [ ] Open the Settings logo picker and choose a supported image.
- [ ] Confirm the preview and saved logo are correct after app restart.
- [ ] Try a non-image file, a file larger than 2 MiB, and cancel/no selection.
- [ ] Confirm invalid/cancelled selection does not clear or corrupt the previously saved logo.
- [ ] Repeat with an image path containing spaces and non-ASCII characters.

## E. Printing

- [ ] Open the standard invoice preview with Arabic customer/product text and long values.
- [ ] Verify columns, totals, margins, clipping, and page breaks.
- [ ] Print to PDF and compare the output with the preview.
- [ ] Open the thermal invoice and verify the configured 58/80 mm layout only where the actual printer and settings support it.
- [ ] Print a synthetic receipt on the actual receipt printer; verify cut/feed behavior and readable Arabic/English glyphs.
- [ ] Confirm UI-only buttons and modal backdrops do not appear on paper.

## F. Accessibility, localization, and display scaling

- [ ] Complete the primary workflows using keyboard only; confirm visible focus and no keyboard traps.
- [ ] Spot-check a screen reader on navigation, dialogs, notifications, and key form controls.
- [ ] Repeat at the Windows scaling levels used by the target shop; check clipped dialogs and tables.
- [ ] Review Arabic RTL and English LTR on Dashboard, Products, Sales, Purchases, Customers, Suppliers, Installments, Reports, Settings, alerts, and invoice previews.
- [ ] Include long labels, long customer/product names, narrow windows, empty states, errors, and validation messages.
- [ ] Check contrast for primary text, muted text, focus indicators, errors, disabled controls, and status colors.

## G. Workflow regression

- [ ] Repeat Phase 9 saved-search checks for Products, Customers, and Suppliers.
- [ ] Repeat selected CSV export checks for Products, Customers, and Suppliers, including formula-like input.
- [ ] Reconcile report totals and date filters against the synthetic records.
- [ ] Confirm staff cannot see profit/cost fields while authorized financial roles can.
- [ ] Switch branches and users; confirm saved searches, selected rows, search results, and financial visibility do not leak.
- [ ] Confirm search, export, and print do not mutate stock, sales, purchases, customer, supplier, or installment records.

## Result log

| Section | Result | Evidence reference | Defects / notes |
|---|---|---|---|
| Fresh install | Not run | | |
| Upgrade | Not run | | |
| Backup/recovery | Not run | | |
| File selection | Not run | | |
| Printing | Not run | | |
| Accessibility/scaling | Not run | | |
| Arabic RTL / English LTR | Not run | | |
| Workflow regression | Not run | | |

Do not mark an item passed without execution on the recorded build and Windows profile. CI results belong in the PR and do not replace this runbook.
