# Phase 10 — Collections and Operational Alerts

**Status:** Inventory Health (Batch 1) and Sales & Purchasing Performance (Batch 2) are merged through PRs #26 and #27. Collections and Operational Alerts (Batches 3 and 4) are consolidated in PR #28 on `feature/phase-10-operational-intelligence`; final CI and merge are pending.

## 1. Collections and installment operations

### Endpoint

`GET /api/reports/collections`

The endpoint is authenticated, resolves the active branch through `branchContext`, and requires Dashboard resource access. It returns `available:false` when the user lacks Installments resource access.

### Current verified data

The existing installment model stores contract-level `total`, `paid`, `remaining`, and `months` values. The summary reads these records for the resolved branch and does not mutate any contract.

- **Total contracts:** all installment records in the resolved branch.
- **Active:** `remaining > 0`, all amounts present/non-negative, and cent-rounded `total = paid + remaining`.
- **Settled:** `remaining = 0`, all amounts present/non-negative, and cent-rounded `total = paid + remaining`.
- **Inconsistent:** any null, negative, or cent-rounded mismatched balance row.
- **Paid-to-date and remaining balances:** aggregate only reconciled contracts and return only for roles allowed by `canViewFinancialDetails(role)`.

A mismatch is not silently converted into a settled or active contract. Inconsistent contracts remain separately visible and are excluded from reconciled financial sums.

### Data-model limitations

The current schema does not persist:
- a contractual first due date or due-day policy;
- individual installment schedule rows with contractual due dates and amounts;
- individual payment-event rows with payment date, amount, method, and reference.

Therefore the API explicitly returns `schedule.available = false`, `dueAmount = null`, `overdueAmount = null`, and `paymentHistoryAvailable = false`, together with explanatory reasons. No amount is estimated from the `months` field or from the remaining contract balance.

A future due/overdue feature requires an approved business policy for installment frequency and first due date, schema changes to persist each contractual installment, and a durable payment-event ledger. Existing historical payments cannot be reconstructed accurately from aggregate balances alone.

## 2. Operational alerts and follow-through

The Alerts Center retains the existing zero/low-stock and pending-installment signals and adds:
- **Overstock:** sourced from Inventory Health and accompanied by stock-cover days.
- **Slow-moving:** sourced from Inventory Health and accompanied by days since last recorded sale.

Movement alerts are included only when the Inventory Health snapshot's local `asOfDate` matches the current local day. A failed request or stale snapshot produces a visible warning; stale movement data is not presented as a current actionable alert.

Dismissal IDs include measured evidence (days of cover/days since last sale), so a materially changed condition can reappear after dismissal. Dismissal state remains scoped by authenticated user and active branch.

Open actions reuse existing Products/Installments destinations and are shown only when the user has access to the target route. Installment alert amounts and amount-derived severity are hidden from roles without financial-detail permission.

## 3. Security and data boundaries

- Collections is read-only and branch-scoped.
- No caller-provided branch ID is trusted as the source of authorization.
- Financial values follow the shared role policy.
- Null, negative, and mismatched contract balances are treated as inconsistent.
- Failed/stale inventory-health source data is withheld from current alerts.
- No new dependency, data migration, or mutation workflow is introduced in this follow-up.

## 4. Tests and release gates

Backend tests cover reconciliation, missing/inconsistent balances, financial projection, Installments resource access, owner branch selection, local-role branch override denial, and read-only behavior.

Electron interaction tests cover:
- Dashboard collections data and the explicit unavailable due-date message;
- fresh overstock/slow-moving alerts;
- stale inventory snapshot warning and alert suppression;
- non-financial installment alert amount masking.

Final merge requires the backend suite, Electron interaction tests, production frontend build, root/backend dependency audit gates, CodeQL, and Windows installer/portable packaging to pass on the same PR #28 head. Manual packaged Windows verification and Phase 9 desktop verification remain separate release checks.
