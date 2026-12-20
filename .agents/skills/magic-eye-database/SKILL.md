---
name: magic-eye-database
description: Use when changing the SQLite schema, migrations, indexes, triggers, transaction boundaries, data retention, or backup compatibility for Magic Eye ERP.
---

# Magic Eye database workflow

## Read first

- `AGENTS.md`
- `backend/db.js`
- `backend/migrations/`
- Tests that create disposable databases and the workflow tests for affected tables
- The data-model findings in `docs/ERP_TRANSFORMATION_AUDIT.md`

## Workflow

1. Inspect the current schema, foreign keys, triggers, indexes, migration ledger, and every read/write path for affected data.
2. Design an additive, versioned migration. Define defaults only when they are objectively safe; keep ambiguous legacy records available for owner mapping.
3. Make multi-table business effects transactional and preserve constraints that enforce branch and relationship ownership.
4. Test migration from a fresh database and a representative prior schema, repeat migration for idempotency, and test rollback on injected failure.
5. Check query plans and add indexes only for measured or clear access paths.
6. Confirm the backup and packaged-app rules still exclude customer databases, backups, logs, uploads, and secrets.

## Guardrails

- Never open, reset, migrate, seed, or copy a user's installed production database.
- Do not delete records to simplify a schema change or assign legacy rows to a branch/activity by guesswork.
- Keep posted financial and inventory history traceable; use append-only adjustments where required.

## Completion evidence

Record the migration version, upgrade paths exercised, integrity checks, rollback result, and data that requires owner review.
