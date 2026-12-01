# Phase 11 — Security, data integrity, and operational recovery

## Goal

Reduce the remaining high-risk gaps identified by the repository's technical and security reviews without rewriting the ERP architecture or changing production data semantics.

This phase is evidence-led. A finding is not a defect until the relevant route, caller, data contract, and existing protections have been traced. Do not remove or restrict a compatibility path merely because it looks unused; first establish all callers and stored-data dependencies.

## Scope and workstreams

### 1. Route and authorization assurance
- Build a complete route inventory covering HTTP method, authentication, role/resource/page policy, branch context, data returned, and mutation side effects.
- Verify direct API denial for unauthorized roles and cross-branch IDs, including less-used system, branch, user, and reporting routes.
- Confirm that owner-wide operations are explicitly distinguished from branch-local operations.
- Add regression tests for any confirmed authorization gap.

### 2. File and static-content boundary
- Trace every upload, logo, attachment, and static-file caller from UI to storage and retrieval.
- Establish whether `/uploads` contains or is expected to contain user-controlled content; inspect filename generation, type/size validation, path containment, and authorization.
- Do not change public/static compatibility until actual callers and existing stored paths are known.
- Add traversal, content-type, access-control, and missing-file tests where applicable.

### 3. Transaction and financial integrity
- Map each sale, purchase, installment payment, reversal, customer-history, and branch-mapping mutation to its transaction boundary.
- Inject failures at write boundaries and assert that inventory, balances, and source records either all commit or all roll back.
- Preserve historical records when reversal cannot be proven safe; never infer missing legacy values.

### 4. Backup, restore, and recovery
- Verify online backup output, SQLite integrity, destination permissions, naming collisions, and behavior during active writes.
- Inspect any restore workflow before changing it; restore must never overwrite the active database without a verified backup and explicit owner-controlled confirmation.
- Exercise fresh install, upgrade-over-existing-data, restart, and backup recovery against disposable fixtures only.

### 5. Logging and privacy
- Trace request logs, activity logs, error logs, and audit records.
- Keep query strings, credentials, tokens, customer financial details, and other unnecessary sensitive values out of access logs.
- Confirm log event uniqueness, bounded fields, and correct branch/user attribution.

### 6. Release and desktop verification
- Keep automated CI, CodeQL, dependency audits, Electron interaction tests, and Windows packaging as merge gates.
- Record manual Windows/Electron verification separately; a successful package build is not proof of a successful install, upgrade, print, backup, or restore.
- Use a disposable installation and synthetic database. Never test destructive paths against a live user database.

## Acceptance criteria

- Every mounted API route is represented in the authorization inventory.
- Confirmed high/critical security or data-integrity defects have regression tests and fixes.
- No unverified behavior is represented as completed.
- Backend tests, Electron interaction tests, production build, dependency audits, CodeQL, and Windows installer/portable packaging pass on the same PR head.
- Documentation records findings, evidence, limitations, and remaining manual release checks.
- No secrets, live databases, backups, generated installers, or user data are committed.

## Out of scope unless evidence requires it

- Replacing React, Express, Electron, SQLite, or the current modular-monolith architecture.
- Rewriting all routes or styling for consistency alone.
- Adding an installment due-date schedule without an approved business policy and migrated payment-event model.
- Automatically mapping legacy records to branches or merging ambiguous customer/user identities.
- Production release or destructive database operations without explicit owner approval.

## Initial audit observations

- The security review identifies route-by-route authorization, upload/static serving, transactional mutations, cookie/CSRF assumptions, logging, and seed/first-run lifecycle as open review areas.
- The current server mounts `/uploads` as static content, while the route inventory inspected at phase start did not show an upload API route. This is an investigation item, not yet a confirmed exposure: all frontend references and persisted logo/attachment paths must be traced before changing it.
- The dedicated `backend/middleware/logger.js` appears separate from the inline request logger in `backend/server.js`; usage must be established before modifying it.
- Existing tests already cover key sale/purchase rollback, branch isolation, role access, backup integrity, and user identity cases. Phase 11 should extend these tests only where the route/data review identifies a real gap.

## Progress (updated after PR #30 merge)

- [x] Create isolated Phase 11 branch from the verified Phase 10 mainline commit.
- [x] Build the initial mounted-route inventory for all 12 API modules and record visible middleware, static mounts, and follow-up checks in `docs/PHASE_11_ROUTE_INVENTORY.md`.
- [ ] Complete the exact per-route role/resource/page and cross-branch denial review.
- [ ] Complete upload/static-content call-chain review.
- [ ] Complete transactional mutation matrix and gap tests.
- [x] Fix the confirmed backup-directory mismatch: backup creation and backup inventory now use one canonical directory derived from the actual SQLite database path; add a regression test with `APP_DATA_DIR` and `DB_FILE` intentionally separated.
- [x] Make multi-key system settings updates and reset atomic using an immediate SQLite transaction; add injected-failure tests proving partial writes roll back.
- [x] Attribute known-account login success/failure, disabled-account, password-change, and logout events to the authenticated user's branch so the branch-scoped activity audit can display them; add tests for branch attribution and cookie security attributes.
- [ ] Complete backup/recovery and logging/privacy review.
- [x] Merge the confirmed backup-directory, atomic-settings, and branch-attributed authentication-audit fixes through PR #30; backend tests, Electron interaction tests, frontend build, dependency audits, CodeQL, and Windows installer/portable packaging passed on the final PR head.
- [ ] Complete the remaining manual Windows install/upgrade, printer, file-dialog, backup/recovery, and disposable-database checks before production rollout.


## Confirmed findings and fixes in progress

### Backup inventory could inspect a different directory than backup creation

The database backup helper writes to `path.dirname(dbPath)/backups`, while the owner-only backup inventory endpoint independently used `APP_DATA_DIR/backups`. Packaged Electron currently sets both paths under the same per-user data directory, but the backend explicitly supports an independently configured absolute `DB_FILE`; in that supported configuration a successful backup could be absent from the inventory.

**Fix:** export the canonical backup directory from the database module and use it for both backup creation and inventory listing. The system branch test now deliberately separates `APP_DATA_DIR` from `DB_FILE` and asserts the created snapshot is listed.

### System settings writes were not atomic

The owner-only settings update and reset endpoints iterated over multiple key/value writes without a transaction. A database error partway through could leave a partially applied configuration while returning HTTP 500.

**Fix:** persist the complete settings object in one immediate SQLite transaction. An injected SQLite trigger fails a middle write and verifies that both update and reset preserve the complete pre-request settings state.

These fixes were merged to main through PR #30 on 2026-12-01. The PR's automated test/build, dependency audit, CodeQL, Electron interaction, and Windows packaging gates passed on its final head.


### Authentication events were missing from branch-scoped activity history

Before PR #30, the authentication route called the shared activity logger without the user's branch ID for successful logins, known-user failures, password changes, and logout. The activity endpoint intentionally filters by `branch_id`, so those events were stored globally with no branch and omitted from the branch activity view.

**Fix (merged in PR #30):** pass the database-backed user's branch ID to the logger for events where the account is known. Unknown/ambiguous usernames remain unassigned rather than guessing a branch. Regression tests assert that successful and failed known-account logins are attributed to the account's branch; the login test also guards the existing HttpOnly/SameSite=Strict cookie attributes.
