# Phase 16 — Legacy branch reconciliation preflight and rollout safety

**Status: Implemented and merged through PR #37 on 2026-12-02.** The final tested head was `54808cca56293b04a8840c062e5d512893828b46`; merge commit: `5c9c39903e74c1d1724d31475fb5f019ffb42a04`.

## Scope and evidence

Phase 5 introduced branch ownership, server-resolved branch context, branch-scoped queries and writes, cross-branch relationship guards, owner-only branch administration, and an explicit legacy mapping workflow. Phase 16 closes the additional preflight gap by validating the exact selected records and target branch before the owner can initiate assignment.

The implementation is merged and its automated gates passed. No installed-shop or production database was accessed or mapped. Actual legacy-data review, backup, owner approval, and mapping remain a separate manual rollout activity.

## Goals

- Add a read-only owner-only preflight for a selected set of legacy records and one active target branch.
- Detect missing IDs, already-assigned rows, and relationship conflicts before attempting a write.
- Resolve dependencies against records that are already owned by the target branch or are included in the same explicit selection.
- Keep the assignment write endpoint authoritative by repeating all validation inside the IMMEDIATE transaction.
- Present the preflight result and backup behavior clearly in the owner branch-management workspace.

## Implemented API behavior

The preflight endpoint accepts one active target `branch_id` and the same bounded `records` selection format as the assignment endpoint.

It returns a structured, read-only result containing:
- Selected record counts by table and the total selected count.
- Whether the requested target branch is active.
- Records that no longer exist or are already assigned.
- Missing or cross-branch parent relationships for sales, purchases, and installments.
- `ready` only when the exact selection can be attempted against the exact target branch at the time of preflight.

The endpoint must not create a backup, insert logs, update `branch_id`, or expose hidden financial fields. It is not a signed authorization token and it does not reserve rows.

## Assignment behavior

- Keep the 500-record maximum and allow only the existing legacy table allowlist.
- Create the backup before any assignment write.
- Recheck branch activity, record existence, unassigned state, and all relationship constraints inside the same IMMEDIATE transaction.
- Fail atomically if any selected row changed after preflight.
- Keep the current activity log record with selected table counts and target branch.
- Do not automatically fill in parent records, infer branch ownership, or backfill legacy history.

## Owner UI behavior

- Add an explicit “Validate selection” action.
- Display blockers and table-level counts for the selected target branch.
- Bind validation to the current branch and selection. Any selection or target change invalidates the displayed preflight result.
- Enable the final assignment action only after the current selection has passed preflight.
- Keep the final confirmation explicit and state that a database backup is created before assignment.
- Refresh summary and previews after success; clear stale selections and validation state.

## Automated test evidence and manual acceptance

- Preflight is owner-only and strictly read-only.
- Preflight for valid parent/master rows and transactions included in the same selection returns ready.
- Preflight recognizes parent rows that are already assigned to the target branch.
- Missing rows, already-assigned rows, inactive targets, unknown tables, duplicate IDs, oversized batches, and relationship mismatches produce a blocked result or validation error.
- Preflight never exposes product cost, sale profit, customer financial fields, or data belonging to another branch.
- If records or branch status change between preflight and assignment, the write transaction rejects the operation and does not partially assign any row.
- Windows Electron interaction tests cover selection changes invalidating preflight and the confirmation/backup messaging.
- Backend suite, frontend build, audits, Windows installer/portable verification, and CodeQL pass on the same final PR head.

### Verification on the final PR head

- Backend suite: **270 passed, 0 failed**.
- Frontend production build: passed.
- Root and backend dependency audits: **0 known vulnerabilities**.
- Windows backend tests and Electron interaction tests: passed.
- Windows installer and portable package builds: passed.
- Windows package-content verifier and SHA-256 manifest generation: passed.
- CodeQL: passed on the same final head.
- CI run: [46810237438](https://github.com/abdelrhman-elmsawy/Magic-Eye-ERP/actions/runs/46810237438); CodeQL run: [46810237256](https://github.com/abdelrhman-elmsawy/Magic-Eye-ERP/actions/runs/46810237256).

**Still open:** run the preview against a disposable copy of the actual installed database, review the exact branch mapping with the owner, take and verify a backup, and only then allow the owner to perform any approved mapping. Do not treat passing CI as approval to touch live data.

## Explicit non-goals

- No automatic or bulk assignment of historical records.
- No inferred mapping from user branch, branch names, data labels, or localStorage.
- No changes to the branch ownership model or cross-branch role permissions.
- No live-database rehearsal or production assignment from CI.
- No shared product/customer/supplier catalog migration.
