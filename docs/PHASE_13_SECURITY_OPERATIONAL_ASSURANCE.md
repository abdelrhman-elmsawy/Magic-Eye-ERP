# Phase 13 — Security boundaries and operational resilience

## Goal

Close confirmed security and data-handling gaps carried forward from the Phase 11 review while preserving existing ERP workflows, database compatibility, role policy, and branch ownership. This is an evidence-led phase, not a speculative rewrite.

Deliver Phase 13 as one consolidated pull request. Do not commit live databases, ignored seed files, backups, logs, or generated installers.

## Confirmed production fixes

### Settings logo input boundary

The Settings UI accepts an image file up to 2 MiB and converts it to a data URL stored through the owner-only `PUT /api/system/settings` endpoint. The renderer's existing size limit is now enforced independently at the API boundary. Oversized values receive HTTP 413 before any settings are written.

Regression tests verify acceptance/persistence of a small data URL, rejection of oversized input, and preservation of existing settings after rejection.

### Windows package database exclusion

The Electron package file list previously excluded `backend/database*` but explicitly re-included `backend/database-seed.db`. That seed file is not tracked, but an ignored local copy could have entered an installer. The explicit include is removed, with a regression test protecting the database exclusion.

### Atomic customer and supplier deletion

Customer and supplier deletion previously separated the dependent-history check from the delete. Both now execute within one SQLite `BEGIN IMMEDIATE` transaction, use branch-qualified deletes, and verify the affected-row count. Existing dependent sales, installments, or purchases continue to block deletion.

## Additional security and operational assurance

- Route map and middleware inventory: [`PHASE_13_ROUTE_SECURITY_MATRIX.md`](PHASE_13_ROUTE_SECURITY_MATRIX.md). It documents all 12 mounted API routers, public login exception, owner-only/global routes, branch-scoped system routes, role/resource checks, projections, and mutation side effects.
- `routeAuthorizationInventory.test.js` asserts authentication on every registered route except `POST /api/auth/login`, branch context on branch-scoped routers, owner-only branch/system administration, and full-admin system/history/user actions.
- `phase13RouteIsolation.test.js` adds cross-branch ID access tests for customer/supplier/product detail and mutation, sales/purchase reversal, installment delete/payment, user update/password/delete, and nested customer/supplier history. Rejected cross-branch writes are verified not to change source rows or stock.
- `/uploads` is still public for backwards compatibility. Its static middleware now blocks dotfiles, directory indexes, encoded traversal, and symlink components that point outside the configured upload root. It sets `X-Content-Type-Options: nosniff` and `Cache-Control: no-store`. The real historical contents/public-private expectations of customer installations still require owner review; the mount is not removed or silently made private.
- Cookie-authenticated browser mutation behavior has a negative-Origin integration test. The allowlist is preserved, requests without Origin remain accepted for local desktop/CLI clients, and an unapproved browser Origin is rejected before the mutation route.
- Electron first-run setup is isolated in `desktop/firstRunSetup.js`. Disposable tests verify one-time credentials, per-install JWT secret generation/reuse, packaged-seed copy only for a fresh database, and preservation of an existing database/admin.
- Root dependency audit identified new December 1, 2026 tar 7.x advisories. Root `tar` is updated to patched 8.0.4 behind a local adapter preserving the Node writable-stream extraction API used by build tooling. A dedicated regression test covers both file and streaming extraction.
- Existing backup, SQLite integrity, file-backed upgrade/restore, transaction rollback, role/resource, financial projection, logging, and activity-redaction suites remain part of the backend tests. No production database, real upload directory, or real backup is accessed by CI.

## Remaining acceptance criteria

### Automated repository assurance

- [x] Inventory all 12 route modules and document authentication, owner-only, full-admin, resource/page, and branch-scope boundaries.
- [x] Verify cross-branch detail/update/delete/reversal/payment and nested-history paths with disposable fixtures.
- [x] Verify existing financial visibility and response redaction for staff, cashier, storekeeper, accountant, manager, admin, owner, and superadmin.
- [x] Trace renderer references to `/uploads`, logos, attachments, and multipart upload APIs; only the settings-logo data URL flow is active.
- [x] Verify public legacy file serving, hidden-file/index/missing-file denial, encoded traversal, double-encoded traversal, and symlink containment with synthetic fixtures.
- [x] Map transaction boundaries for sale, purchase, installment payment, reversal, customer-history linking, user administration, and branch legacy assignment; add failure tests for the confirmed customer/supplier delete race.
- [x] Verify online backup, SQLite integrity, and restore/upgrade preservation with disposable file-backed fixtures.
- [x] Verify first-run credentials and packaged seed lifecycle without overwriting an existing database or administrator.
- [x] Verify cookie attributes, configured CORS allowlist, and negative-Origin denial before cookie-authenticated mutation.
- [x] Review active request/activity logging for query-string, IP, and sensitive-value exposure using existing regression coverage.
- [x] Pass backend tests, Electron interaction tests, frontend build, root/backend dependency audits, CodeQL, and Windows installer/portable packaging on the same final PR head (PR #34; commit 8b06730, 261/261 backend tests).

### Owner-controlled installation acceptance

- [ ] Inspect real, owner-controlled `userData/uploads` contents and map historical public/private file expectations before changing the static mount.
- [ ] On supported Windows installations, verify first-run credential display, backup destination permissions/ACLs, restore destination behavior, file dialogs, and upgrade-over-existing-data.
- [ ] Confirm backup/restore and legacy upload behavior against an owner-approved real installation copy. Never use live production data for destructive tests.

## Explicit non-goals

- No production database migration or legacy branch assignment.
- No restore/overwrite operation against a live database.
- No automatic account/customer identity merging.
- No unverified removal or privatization of the `/uploads` static mount.
- No architecture replacement unrelated to a confirmed finding.
- No production release without explicit owner approval.
