# Phase 13 — Security boundaries and operational resilience

## Goal

Close confirmed security and data-handling gaps carried forward from the Phase 11 review while preserving existing ERP workflows, database compatibility, role policy, and branch ownership. This is an evidence-led phase, not a speculative rewrite.

Deliver Phase 13 as one consolidated pull request. Do not commit live databases, ignored seed files, backups, logs, or generated installers.

## Confirmed work

### 1. Settings logo input boundary

The Settings UI accepts an image file up to 2 MiB and converts it to a data URL stored through the owner-only PUT /api/system/settings endpoint. Before this phase, the size check existed only in the renderer; an authenticated owner could bypass it and submit a much larger logo value through the API.

**Fix:** enforce the corresponding base64-expanded value limit at the API boundary and reject oversized values with HTTP 413 before any settings are written.

**Regression coverage:** a small data URL is accepted and persisted; an oversized value is rejected; existing settings remain unchanged after rejection.

### 2. Windows package database exclusion

The Electron package file list excluded backend/database* but then explicitly re-included backend/database-seed.db. That seed file is not tracked in the repository, but an ignored local copy could still be selected by the explicit packaging rule.

**Fix:** remove the explicit seed include and retain the database exclusion.

**Regression coverage:** the root package manifest must keep the database exclusion and must not explicitly include a database or seed file.

## Security review findings retained without speculative changes

- /uploads is mounted as static content, but no multipart upload route is mounted in the current backend route modules. Settings logos are stored as data URLs in SQLite. Keep the static mount until legacy persisted paths and all renderer references have been checked.
- The owner-only GET /api/system/backup endpoint creates a backup. No caller was found in the Settings screen inspected. Do not change its HTTP method until every caller and compatibility requirement has been traced.
- The package tree does not contain backend/database-seed.db; do not add it back to the repository or installer.
- No production database, user upload directory, or real backup is to be accessed during tests.

## Remaining acceptance criteria

### Route and authorization assurance

- [ ] Map each mounted route to authentication, role/resource/page policy, branch scope, response fields, and mutation side effects.
- [ ] Verify direct denial and cross-branch ID access for detail, update, delete, reversal, and nested-history routes.
- [ ] Verify financial projections for staff, cashier, storekeeper, accountant, manager, admin, owner, and superadmin where each route is accessible.

### Files and static content

- [ ] Trace every renderer reference to /uploads, logo, and attachment values.
- [ ] Confirm path containment, public/private expectations, and legacy compatibility before changing static serving.
- [ ] Verify missing-file and traversal behavior with synthetic fixtures.

### Transactions and recovery

- [ ] Map sale, purchase, installment payment, reversal, customer-history, user-administration, and branch-mapping writes to transaction boundaries.
- [ ] Add failure-injection tests only where a real partial-write gap is found.
- [ ] Verify online backup, SQLite integrity, restore safety, destination permissions, fresh install, and upgrade-over-existing-data using disposable fixtures only.
- [ ] Verify first-run credentials and seed lifecycle without shipping a seed database or resetting existing users.

### Sessions, logging, and privacy

- [ ] Verify cookie attributes, CORS, and CSRF/origin assumptions for cookie-authenticated mutations.
- [ ] Review active request, activity, and error logging for sensitive values, spoofable attribution, duplicate events, and retention.
- [ ] Keep error responses generic in production and avoid logging request bodies, tokens, or query-string customer data.

### Release gates

- [ ] Backend tests pass.
- [ ] Electron interaction tests pass.
- [ ] Frontend production build passes.
- [ ] Root and backend dependency audits report zero known vulnerabilities.
- [ ] CodeQL passes.
- [ ] Windows installer and portable package both build from the same PR head.
- [ ] Manual Windows/Electron checks and owner-controlled legacy mapping remain separate release gates.

## Explicit non-goals

- No production database migration or legacy branch assignment.
- No restore/overwrite operation against a live database.
- No automatic account/customer identity merging.
- No unverified removal of the /uploads static mount.
- No redesign or architecture replacement unrelated to a confirmed finding.
- No production release without explicit owner approval.
