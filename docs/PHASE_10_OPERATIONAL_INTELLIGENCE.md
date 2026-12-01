# Phase 10 — Operational Intelligence

**Status:** Inventory Health Batch 1 is merged through PR #26. Sales/purchasing performance, collections snapshot, and stale-aware operational alerts are implemented together on `feature/phase-10-operational-intelligence`; final consolidated PR CI and merge remain pending.

## Scope

This phase extends the Dashboard and Alerts Center with read-only operational decision support. It does not mutate stock, create purchase orders, change installment states, or fabricate due dates or payment history.

## 1. Inventory health (merged PR #26)

The existing `GET /api/reports/inventory-health` endpoint is authenticated and requires Dashboard and Products resources. It resolves the active branch server-side and returns status rules, counts, and up to 50 candidate products.

- Zero/negative stock: quantity <= 0.
- Low stock: positive quantity at or below the configured minimum.
- Overstock: more than 60 days of cover at trailing 30-day sales rate.
- Slow-moving: positive stock with no recorded sale for at least 30 days.
- Products with no sales history remain unclassified for movement.

The endpoint exposes no product prices, costs, revenue, profit, or inventory valuation.

## 2. Sales and purchasing performance

### Endpoint

`GET /api/reports/performance?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`

Both custom boundaries must be supplied together. Dates are inclusive local calendar dates. Without parameters, the endpoint compares the latest 30 days (ending today in the server's local date) with the immediately preceding 30 days. Custom periods are limited to 366 days and reject invalid, reversed, partial, or future windows.

### Response shape

- `current` and `previous` contain period boundaries plus sales/purchase aggregates.
- Sales: transaction count, units sold, and revenue for roles with Sales resource access.
- Purchases: transaction count and units purchased for roles with Purchases resource access. The monetary total is null for roles without financial-detail permission.
- Product movement: up to 20 branch-owned products with units sold, units purchased, and purchased-minus-sold units in the current period. Legacy rows with null product IDs use normalized exact product-name matching within that same branch; non-null product IDs match only by ID.

This movement summary does not represent a complete stock ledger: manual adjustments, returns, and opening balances are outside the calculation.

## 3. Collections and installment operations

### Endpoint

`GET /api/reports/collections`

The endpoint requires Dashboard resource access and returns `available:false` when the role lacks Installments resource access. It reads only current installment records for the resolved branch.

- Contract counts: total, active (remaining > 0), settled (remaining is zero and paid equals total to the cent), and inconsistent (stored total does not equal paid plus remaining to the cent, or remaining is negative).
- Paid-to-date and remaining-balance sums are included only for roles allowed to view financial details.
- No payment or contract state is changed.

### Important data limitation

The current installment data model stores aggregate `total`, `paid`, `remaining`, and `months`. It does not store:
- contractual due dates or an installment-by-installment schedule;
- payment-event rows with dates, amounts, methods, and references.

As a result, the endpoint explicitly returns:
- `schedule.available = false`;
- `schedule.dueAmount = null`;
- `schedule.overdueAmount = null`;
- `paymentHistoryAvailable = false`, with a reason.

This is deliberate. The UI explains that due/overdue values are unavailable rather than inferring a first due date or treating the contract's `months` field as a due schedule. A complete due/overdue feature requires a business-approved frequency and first-due-date policy, a schema migration for contractual schedule rows, and a persisted payment-event ledger. Existing payment history cannot be reconstructed from aggregate balances.

## 4. Operational alerts and follow-through

The Alerts Center continues to surface zero/low-stock and pending-installment alerts and adds overstock/slow-moving signals from the Inventory Health API.

- Signals are included only when `asOfDate` is current for the user's local day.
- Failed or stale inventory-health data is withheld from actionable alerts, with a visible warning.
- Overstock alerts show days of cover; slow-moving alerts show days since last sale.
- Dismissal IDs include the measured evidence so materially changed signals can reappear.
- Existing dismissal storage remains isolated by authenticated user and active branch.
- Open actions reuse existing Products/Installments routes and are hidden when the role cannot access the destination.
- Installment amounts and amount-derived severity are hidden from non-financial roles.

## Authorization and data boundaries

- All new endpoints require authentication and server-resolved branch context.
- Sales, Purchases, Products, and Installments aggregates are projected independently based on resource permissions.
- Monetary purchase/collection values use the shared financial-detail role policy.
- The APIs are read-only. No migrations or new dependencies are introduced by this consolidated work.

## Tests and release gates

Added coverage includes:
- date helper validation and equal-length period calculation;
- sales/purchase aggregation, empty periods, local date boundaries, custom period validation, product movement, and legacy product-name matching;
- role and resource projection, financial value withholding, owner branch selection, local administrator branch override denial, and branch isolation;
- collection paid/remaining totals, settled/inconsistent contract reconciliation, and explicit due-date/payment-history unavailability;
- Dashboard rendering, product navigation, fresh/stale inventory alerts, and non-financial installment alert masking.

Final merge requires all backend tests, Electron frontend interactions, production build, dependency audit gates, CodeQL, and Windows installer/portable packaging to pass on the final consolidated PR head. Manual packaged Windows verification remains outstanding and is not replaced by CI.
