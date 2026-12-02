# Phase 16 — Legacy branch reconciliation preflight and rollout safety

## Scope and evidence

Phase 5 already introduced branch ownership, server-resolved branch context, branch-scoped queries and writes, cross-branch relationship guards, owner-only branch administration, and an explicit legacy mapping workflow. The legacy mapping workspace currently supports summary counts, bounded non-financial previews, explicit ID selection, pre-assignment SQLite backup, a transactional assignment operation, and audit logging.

The remaining confirmed engineering gap is that an owner sees a generic confirmation and then attempts assignment. The current workspace does not provide a read-only validation report for the exact selected records and target branch before creating the backup and attempting the write.

Issue #8 remains open with an old baseline description that predates Phase 5. The branch-isolation implementation is already merged. This phase focuses only on safer legacy reconciliation and does not claim that any installed database has been mapped.

## Goals

- Add a read-only owner-only preflight for a selected set of legacy records and one active target branch.
- Detect missing IDs, already-assigned rows, and relationship conflicts before attempting a write.
- Resolve dependencies against records that are already owned by the target branch or are included in the same explicit selection.
- Keep the assignment write endpoint authoritative by repeating all validation inside the IMMEDIATE transaction.
- Present the preflight result and backup behavior clearly in the owner branch-management workspace.

## Planned API behavior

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

## Test plan

- Preflight is owner-only and strictly read-only.
- Preflight for valid parent/master rows and transactions included in the same selection returns ready.
- Preflight recognizes parent rows that are already assigned to the target branch.
- Missing rows, already-assigned rows, inactive targets, unknown tables, duplicate IDs, oversized batches, and relationship mismatches produce a blocked result or validation error.
- Preflight never exposes product cost, sale profit, customer financial fields, or data belonging to another branch.
- If records or branch status change between preflight and assignment, the write transaction rejects the operation and does not partially assign any row.
- Windows Electron interaction tests cover selection changes invalidating preflight and the confirmation/backup messaging.
- Backend suite, frontend build, audits, Windows installer/portable verification, and CodeQL pass on the same final PR head.

## Explicit non-goals

- No automatic or bulk assignment of historical records.
- No inferred mapping from user branch, branch names, data labels, or localStorage.
- No changes to the branch ownership model or cross-branch role permissions.
- No live-database rehearsal or production assignment from CI.
- No shared product/customer/supplier catalog migration.
