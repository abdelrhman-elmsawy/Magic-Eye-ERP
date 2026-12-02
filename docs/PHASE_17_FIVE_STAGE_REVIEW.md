# Five-stage product review — consolidated follow-up

**Review base:** `main` at `d6457158e3c99aa889c0b869c9df18a14e3b5885` (2026-12-02).  
**Delivery model:** one consolidated implementation branch and one pull request.  
**Production data policy:** no installed-shop database, customer records, live backup, or active user data was accessed or changed.

## Executive outcome

The code-level review identified and addressed user-administration correctness gaps, missing user-detail API support, transaction-boundary races around master data and financial records, and stale branch data being briefly renderable during branch changes. Regression coverage was added for the confirmed cases.

The Windows package/build pipeline and legacy branch preflight implementation already exist and were reviewed. Those are not treated as complete manual acceptance: a real disposable Windows installation and the owner-controlled legacy mapping exercise remain external acceptance gates.

## 1. User-management audit

### Findings addressed

- Partial user edits could include `is_active=false` even when the user was not changing account status. The client now omits active status unless it was explicitly supplied; the server retains the current value for omitted fields.
- The edit form exposed username changes, but the backend did not persist the new username. The update transaction now supports username changes and checks case-insensitive uniqueness under the same IMMEDIATE write lock.
- The client role validator rejected `owner` and `superadmin` even where an owner/superadmin was authorized to create or assign them. The client accepts the complete role registry; backend owner-only authorization remains authoritative.
- The UI advertised password reset, but the request path and action wiring did not complete the dedicated backend flow. The dedicated `PUT /users/:id/password` action is now wired through the service, CRUD action layer, route props, and password dialog. Password text is preserved exactly, and changing a password increments `token_version` to revoke existing sessions.
- The Users summary counted `last_seen` records as active accounts. It now counts `is_active=1`.
- User save feedback could close the editor after a failed action result. The editor remains open on failure.
- The user detail service expected a `GET /users/:id` endpoint that did not exist. A branch-scoped full-admin detail endpoint now returns a safe projection without password hashes or token-version internals.
- Last-active-owner/full-administrator checks previously ran outside the account write transaction. Update and soft-disable now re-read the target and enforce these invariants inside an IMMEDIATE transaction, with token revocation included in the write.
- Primary administrator protections, self-disable/self-demotion safeguards, branch boundaries, and owner-only role controls are preserved.

### Regression coverage added

- Safe user detail and branch isolation.
- Owner/superadmin role creation by an authorized owner.
- Username rename, case-insensitive duplicate rejection, and active-state preservation on partial edits.
- Password reset exact-value hashing and session invalidation.
- Users screen active count, failed-edit state, and password reset interaction.
- Existing invalid and valid active-flag parsing tests remain in the suite.

## 2. Transaction integrity

### Existing protections confirmed

- Sale creation reads the live product, checks stock and price, resolves customer identity, decrements stock, and inserts the sale in one IMMEDIATE transaction.
- Sale reversal validates the sale and product, restores stock within bounds, and deletes the sale atomically.
- Purchase creation and reversal already use transactions; reversal checks price snapshots, later activity, dependent sales, stock, and whether a purchase-created product can safely be removed.
- Installment payment updates the aggregate balance and inserts an immutable payment-ledger row in one transaction. Failure to write the ledger rolls back the balance update.
- Installment creation records an opening ledger row in the same transaction as the contract.
- Customer history linking and customer/supplier/product deletion guards use write transactions to prevent history checks racing with deletion.
- Existing legacy installment balances are still reported as unrecorded; no historical payment is fabricated.

### Findings addressed

- Product create/update duplicate-name and barcode checks were outside the write transaction. They now re-read and enforce uniqueness in an IMMEDIATE transaction with the corresponding write.
- Customer and supplier phone uniqueness checks on create/update were outside the write transaction. They now run inside an IMMEDIATE transaction with the insert/update.
- Purchase creation previously resolved the supplier before its transaction. The selected supplier is now re-read by ID and branch inside the IMMEDIATE purchase transaction; an unavailable or cross-branch supplier rejects the request before product or purchase writes.
- Installment creation previously resolved the customer before its transaction. Customer identity and branch validation now occur inside the IMMEDIATE contract transaction, preventing a concurrent customer deletion from leaving a stale relationship.

### Regression coverage added

- Concurrent product creation with duplicate case-insensitive names.
- Concurrent product creation with duplicate barcodes.
- Concurrent product rename to the same case-insensitive name.
- Concurrent customer and supplier creation with duplicate branch phone numbers.
- Purchase creation using a nonexistent supplier rejects without creating a product or purchase.
- Installment creation using a nonexistent customer rejects without creating a contract.
- Existing sale/purchase/installment rollback, reversal-order, stock-boundary, branch-scope, and immutable-ledger tests remain part of the full suite.

## 3. Frontend and UX review

- Branch data is keyed to the authenticated user, role, and selected branch. The hook now exposes data only when its context matches the current render context, so a previous branch's data is hidden immediately during a switch rather than waiting for the clearing effect.
- A frontend regression case delays the second branch response and asserts that records from the first branch are not displayed during the transition.
- User administration now shows the correct active-account count, preserves the edit dialog on failure, and exposes a dedicated password-reset dialog with validation and accessible control names.
- Existing UI review confirmed the shared page/surface components, visible focus styling, skip link, toast live regions, keyboard-enabled global search, and modal focus/escape handling are present. This review does not claim complete WCAG conformance or a screen-reader certification.
- The visual review was a source-level and interaction-runner review; final visual checks at real Windows scaling and in both RTL/LTR directions remain in the desktop runbook.

## 4. Windows acceptance and packaging

### Automated evidence already present on main before this follow-up

- Windows CI builds installer and portable packages.
- Package-content verification checks required and forbidden app.asar entries and produces a SHA-256 manifest.
- Windows backend tests and Electron interaction tests run in CI.
- Backup-path regression uses a disposable file-backed database with spaces and non-ASCII path segments.
- The same-main pipeline on review base `d6457158e3c99aa889c0b869c9df18a14e3b5885` completed successfully for CI (including Windows packaging) and CodeQL.

### Still requires a real disposable Windows profile

The Phase 14 runbook remains authoritative. Its unexecuted sections include fresh install and one-time credential display, restart, upgrade-over-existing-data, real backup ACL and recovery-copy rehearsal, Settings file picker, actual thermal printer and print-to-PDF checks, Windows scaling, keyboard-only and screen-reader checks, and RTL/LTR review. These cannot be honestly marked passed by source inspection or a GitHub Actions runner alone.

No production release or upgrade-over-existing-installation was performed by this review.

## 5. Legacy branch migration and owner-controlled acceptance

- Phase 5 branch ownership and isolation and Phase 16 preflight are already merged.
- The preflight is owner-only and read-only; the assignment endpoint repeats validation inside the IMMEDIATE assignment transaction after creating a pre-assignment backup.
- Tests use synthetic isolated databases and cover missing/already-assigned records, dependency relationships, stale preflight, cross-branch access, and all-or-nothing writes.
- No production or installed-shop database was accessed, copied, inspected, or changed in this review.

**Remaining required action:** the owner must use a disposable copy of the actual installed database, review the exact selected record IDs and target branches, approve the complete ID-to-branch mapping, and verify a restorable backup before any explicitly approved assignment. Do not infer branch ownership from names, users, labels, IDs, timestamps, or localStorage. Issue #8 remains open until the owner-run evidence is recorded.

## Verification to run for this consolidated pull request

- [ ] Backend test suite, including new user/master-data/financial relationship regressions.
- [ ] Electron frontend interaction suite, including user and branch-switch regressions.
- [ ] Frontend production build.
- [ ] Root and backend dependency audits.
- [ ] Windows backend/Electron tests, installer and portable builds, package verifier, and SHA-256 manifest.
- [ ] CodeQL on the exact final PR head.

The checklist above is deliberately left open until the CI results for this branch are available. No automated result from the prior main commit is represented as a result for the new follow-up branch.

## Release / data safety boundaries

- Do not use the running shop database for tests, manual acceptance, restoration, or legacy mapping.
- Do not perform live legacy mapping without the owner-approved exact ID-to-branch manifest and a verified pre-assignment backup.
- Do not commit .db files, .env files, user backups, installers, generated manifests, or customer data.
- Keep the consolidated follow-up in one PR and do not merge or release it until its exact-head checks and required owner acceptance are complete.
