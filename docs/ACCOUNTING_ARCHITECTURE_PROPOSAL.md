# Magic Eye Accounting Core — Architecture Proposal

**Status:** Design proposal; no accounting or tax policy is approved by this document.
**Source baseline:** `main` at `5876e1324f3e6c2f3470ae54bc97b3640f216b22`; current implementation commits are recorded in `docs/ERP_TRANSFORMATION_AUDIT.md`.

## Evidence from the current application

- `backend/db.js` creates operational `sales` and `purchases` rows with one product per row. They are branch-scoped records, not accounting journals or document headers with lines.
- Product quantity and cost are operational fields. The schema does not contain a stock-movement valuation ledger or an approved costing method.
- `backend/utils/money.js` provides integer-cent conversion and rounding helpers, while legacy product, sales, purchase, and installment amounts are SQLite `REAL` values.
- Installment payment events have an append-only history. There is no chart of accounts, general journal, ledger, fiscal-period table, or accounting source-posting service.
- `settings.currency` is a display preference. It does not identify transaction currency or provide exchange-rate accounting.

## Proposed target model

The model below separates journal evidence from operational documents. Scope and currency details remain configurable until the owner decisions in the final section are set.

```mermaid
erDiagram
    BUSINESS_ACTIVITY ||--o{ BRANCH : contains
    BRANCH ||--o{ WAREHOUSE : contains
    BUSINESS_ACTIVITY ||--o{ FISCAL_PERIOD : controls
    BUSINESS_ACTIVITY ||--o{ LEDGER_ACCOUNT : owns_or_uses
    BUSINESS_ACTIVITY ||--o{ JOURNAL_ENTRY : scopes
    JOURNAL_ENTRY ||--|{ JOURNAL_LINE : contains
    LEDGER_ACCOUNT ||--o{ JOURNAL_LINE : receives
    JOURNAL_ENTRY }o--o| SOURCE_DOCUMENT : references
```

### Chart of accounts

Each posting account should have a stable ID, account code, Arabic and English names, account type, normal balance, parent account, active/postable state, and the selected business scope. Parent accounts should be non-postable. Uniqueness rules should follow the approved shared-versus-per-activity chart policy.

System posting mappings should refer to account IDs or stable system codes, never display names. Validate that a mapped account is active, postable, and in the same allowed activity scope at posting time.

### Fiscal periods

Periods should belong to the approved business scope and carry start/end dates and an explicit open, closed, or locked state. Posting checks the effective accounting date against the period in the same transaction. Reopening a closed period should require an authorized role and an immutable audit event.

### Journal entry and lines

An entry header should preserve a unique document number, effective date, activity/branch scope, description, source type and source ID, idempotency key, state, creator, timestamps, and optional reversal linkage. A journal line should preserve account ID, debit and credit in integer minor units, and explicitly approved dimensions such as party, cashbox, bank, or warehouse.

Transaction-currency amount, currency code, and exchange rate should be added only after currency policy is selected. Base-currency debit and credit values must remain auditable and reproducible. Amount precision must follow the currency's approved minor-unit and rounding policy.

## Posting invariants

1. A draft may be edited only by an authorized user. A posted entry cannot be edited or deleted; correction creates a linked reversal and, where needed, a replacement.
2. A posted entry has at least two lines. Every line has exactly one positive side: debit or credit. Values are safe integer minor units.
3. Total debit equals total credit in the approved base currency before a posting transaction commits.
4. Every account is active, postable, and valid for the entry's scope. A closed/locked period rejects posting.
5. A unique source reference and idempotency key prevent duplicate posting after retry or concurrent requests.
6. Source document, stock effect, tender/subledger effect, and journal posting commit or roll back together once automatic posting is enabled.
7. Posted records remain queryable by authorized scope and are independently reconciled with source documents and subledgers.

## Safe implementation order

1. Confirm business/activity/branch ownership and ledger scope. Add additive schema for accounts, periods, journal headers, lines, and migration metadata. Do not create production-company seed balances.
2. Add server-side validation, role checks, transactional draft/post/reverse operations, idempotency, and history-focused tests. Start with manual journals only after account template, numbering, and period policy are approved.
3. Add trial balance and general-ledger queries from posted lines; reconcile totals against journal headers and period/scope filters.
4. Add source-account mappings and automatic posting one workflow at a time. Keep each posting service in the same transaction as the operational source effect.
5. Add financial statements only after account classification, retained earnings, tax, inventory valuation, and close-period behavior are defined and covered by reconciliation fixtures.

## Legacy data and cutover

Do not create journal history from the current sales/purchase/installment tables by assuming historical dates, payment method, tax, cost layers, or account mapping. Keep those rows as operational history until an owner-approved import plan exists. A cutover can use a reviewed opening trial balance and separately approved inventory opening quantities/costs; both must reconcile and retain a source record.

The first migration must run against fresh and representative disposable pre-migration databases, be idempotent, preserve all old rows, and roll back fully on injected failure. No installed customer database is a test fixture.

## Owner decisions needed before accounting writes

| Decision | Options to settle | Affected design |
|---|---|---|
| Accounting basis and recognition | Cash/accrual treatment and recognition date by source document | Revenue, expenses, receivables/payables, journals, period reports |
| Activity/branch ownership | Activity-to-branch relationship, shared services, and consolidation permissions | Journal scope, account ownership, consolidated statements, branch filters |
| Legal and tax jurisdiction | Country, tax registrations, invoice/e-receipt provider and certification environment | Tax accounts, rates, invoice fields, integrations, compliance tests |
| Base and transaction currencies | Base currency, foreign-currency support, rate source, settlement and rounding | Currency storage, journal amounts, realized/unrealized gains, statements |
| Fiscal calendar | Start month, period frequency, lock/reopen rules | Period table, posting-date validation, year-end close |
| Chart ownership/template | One shared chart, chart per activity, or approved template copied per activity; supplied bilingual codes if available | Account scope, uniqueness, consolidation, opening balances |
| Inventory costing | FIFO, moving weighted average, or another approved method; negative-stock policy | Stock ledger, COGS, purchase-cost allocation, historical cutover |
| Opening and historical data | Opening balances only, or a reviewed history conversion and mapping | Cutover date, source IDs, conversion tooling, reconciliation fixtures |
| Document/payment policies | Cash versus credit recognition, discounts, additional costs, returns, installment schedule rules | Posting mappings, AR/AP subledgers, payment allocation, reversals |

## Current implementation boundary

The proposal is ready for review. A policy-neutral `business_activities` registry, optional branch association, and owner-only operational summary now exist. These provide branch-level aggregation, not activity-scoped user permissions or general-ledger statements. Until the policies above are selected, safe work is limited to policy-neutral code structure and test fixtures. Do not post existing transactions, generate tax entries, infer opening balances, or enable automatic accounting from operational totals.
