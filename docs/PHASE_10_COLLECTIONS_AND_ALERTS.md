# Phase 10 — Operational Intelligence and Decision Support

**Delivery model:** One integrated Phase 10 delivery. Inventory health (PR #26) and sales/purchasing performance (PR #27) are already merged. This completion adds installment collections intelligence and actionable alerts without creating separate batch pull requests.

## Collections data model

- New installment contracts receive a monthly due schedule. The first due date is supplied by the operator or defaults to one calendar month after the contract is created, using the database's local date.
- Each later due date follows the same day-of-month. If a month is shorter, the date is clamped to that month's final day (for example, January 31 → February 28/29 → March 31).
- Contract value is divided into integer cents across the configured number of months. Any remainder cents are distributed to the earliest scheduled installments so the schedule total exactly equals the contract total.
- Every newly recorded payment is written to an installment receipt ledger and allocated oldest-due-first against unpaid schedule rows in the same SQLite transaction as the contract balance update.
- Initial amounts entered while creating a new contract are stored as dated initial-payment receipts and allocated to the schedule.
- The migration preserves the known cumulative paid amount on existing contracts as one undated `legacy_opening_balance` entry. It deliberately does not invent individual receipts or payment dates.
- Existing contracts are not assigned a guessed due date. Their remaining amount is shown separately as unscheduled until an authorized administrator configures a first due date. When configured, undated legacy credit and any unallocated recorded receipts reduce the schedule oldest-due-first; the undated credit is never counted as dated cash collection.

## KPI definitions

`GET /api/installments/collections/summary` is authenticated, page/resource authorized, and scoped to the server-resolved branch.

- **Due:** unpaid scheduled amounts with due dates on or before the local current date.
- **Overdue:** unpaid scheduled amounts with due dates strictly before the local current date.
- **Due today:** unpaid schedule amounts due on the local current date.
- **Due next 7 days:** unpaid schedule amounts after today through the next seven calendar days.
- **Collected today / this month:** dated payment receipts recorded in the local calendar window. Undated legacy opening balances are excluded.
- **Remaining:** current contract balances. Unscheduled legacy balances are also reported separately so the total is reconcilable.

The summary includes up to 50 contracts with overdue or near-term due installments. The Alerts Center uses these records to create overdue/due-soon alerts and opens the existing Installments list with the customer search prefilled. Dismissal remains scoped by authenticated user and branch.

## User experience

- The Installments page shows due, overdue, current-month collections, and the outstanding balance that still needs a schedule.
- New contracts accept an optional first due date.
- Existing unscheduled contracts expose a schedule-configuration action for administrators.
- Each contract exposes its receipt history, including an explicit “original payment date unavailable” label for migrated legacy balances.
- List rows show scheduled status, due/overdue amounts, and next unpaid due date.
- The Alerts Center distinguishes overdue and upcoming collections while retaining the existing stock alerts and user/branch-scoped dismissal behavior.

## Security and data safety

- All collection queries and mutations use the authenticated branch context; client-supplied branch identifiers are not trusted.
- Collection summary and receipt history require Installments page and resource access.
- Schedule configuration requires the existing administrator gate and Installments page access.
- Payment recording remains transactional; receipt insertion and due-row allocation roll back with a failed balance update.
- Read-only summaries and alerts do not mutate payment state.
- Existing paid balances are preserved; no historical payment dates or receipt breakdowns are fabricated.
- Deleting a never-paid contract removes its schedule-only child rows. Contracts with paid amounts remain protected by the existing deletion guard.

## Verification

Added regression coverage for:
- Month-end date clamping and exact-cent schedule distribution.
- Legacy opening balance preservation without fabricated dates.
- FIFO payment allocation and receipt metadata.
- Strict date validation and idempotent migration.
- Branch-scoped collection totals, overdue alerts, and payment-history IDOR denial.
- Existing installment creation/payment balance guards.

Final CI evidence is recorded in the PR and this document will be updated with exact run identifiers after GitHub Actions completes.
