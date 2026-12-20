---
name: magic-eye-accounting
description: Use when designing or reviewing journals, posting rules, ledgers, financial statements, money calculations, opening balances, periods, or reversals in Magic Eye ERP.
---

# Magic Eye accounting workflow

## Read first

- `AGENTS.md` and `docs/ERP_TRANSFORMATION_AUDIT.md`
- `backend/utils/money.js`
- Existing sales, purchase, installment, and report routes and their tests
- The applicable section in `docs/AL-RAWDA-FEATURE-PARITY.md`

## Workflow

1. State the accounting basis, currency, rounding, posting date, period, source document, and reversal rules required by the change.
2. If an essential rule is not specified, continue with schema-independent work and document the decision needed. Do not silently choose a tax, costing, or historical-posting policy.
3. Calculate server-side using the shared integer-cent helpers. Treat displayed totals as projections, not accounting records.
4. For a journal design, enforce balanced debit and credit totals, valid active accounts, idempotent source references, period rules, and atomic posting.
5. Preserve posted journal history. Correct posted entries with linked reversal and replacement entries rather than overwriting them.
6. Reconcile source documents, subledgers, inventory effects, journals, and statements in tests. Include rounding, duplicate submission, failure rollback, and reversal cases.

## Guardrails

- The current repository has operational sales and installment totals but no general ledger. Do not describe them as double-entry accounting.
- Never fabricate opening balances or infer historical taxes, payment allocations, dates, or stock cost layers.
- Keep permissions and financial redaction enforced by the backend.

## Completion evidence

Show balanced-entry and reconciliation tests, authorization coverage, migration behavior, and an explicit list of accounting decisions still open.
