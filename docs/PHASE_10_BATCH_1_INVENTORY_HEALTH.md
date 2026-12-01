# Phase 10 — Batch 1: Inventory Health Intelligence

**Status:** Implemented on `feature/phase-10-inventory-health`; not merged. Backend/frontend CI and review are pending.

## User problem

The Dashboard already shows a basic low-stock count, but it does not distinguish stock-out risk, stock excess, or products whose recorded movement has slowed. The existing product schema has current quantity and a configured minimum but no maximum-stock target or replenishment lead-time field. The batch therefore uses only recorded stock and sales history; it does not invent a maximum quantity.

## Source data and scope

- Products: `products.id`, `name`, `barcode`, `quantity`, `min_quantity`, and `branch_id`.
- Movement: `sales.product_id`, `product_name`, `quantity`, `created_at`, and `branch_id`.
- All product and sales rows are constrained to the branch resolved by the authenticated `branchContext` middleware.
- For legacy sales with `product_id IS NULL`, the query matches a trimmed, case-insensitive product name only within the same branch. A row with a non-null `product_id` is matched by ID only.
- The calculation is read-only. It does not alter stock, sales, purchases, reorder points, or customer transactions.

## Explainable classification rules

Classification is mutually exclusive, evaluated in this order:

1. **Zero / negative stock:** on-hand `quantity <= 0`.
2. **Low stock:** positive on-hand quantity at or below the product's configured `min_quantity`. A zero minimum does not create an invented low-stock threshold.
3. **Overstock:** trailing 30-day units sold are positive and current quantity represents **more than 60 days** of cover at the average daily sales rate (`quantity / (units_sold_30 / 30)`). Exactly 60 days is not classified as overstock.
4. **Slow-moving:** positive on-hand quantity and the last recorded sale date is **at least 30 days** before the local current date.

Products with no sales history are not automatically labelled slow-moving: the available records cannot distinguish a new product from one that has never sold. The response exposes the rule thresholds and a local as-of date so operators can understand the snapshot.

## API contract

`GET /api/reports/inventory-health`

Requires an authenticated user, valid server-resolved branch context, and both the existing `dashboard` and `products` resource permissions.

Returns:
- `asOfDate` and explicit `rules`
- `summary.totalProducts`, `summary.totalUnits`
- Counts for zero stock, low stock, overstock, and slow-moving products
- Up to 50 attention items with product ID/name/barcode, on-hand quantity, configured minimum, 30/90-day sales units, last-sale date, days since last sale, coverage days, and status

The response excludes selling price, cost price, revenue, profit, purchase totals, and inventory valuation. There are no database migrations.

## Dashboard behavior

- Shows the four attention counts and up to ten ranked candidate products.
- Shows the evidence used for each signal (on-hand quantity, trailing 30-day units, configured minimum, days since last sale, or days of cover).
- Opens the matching product in the existing Products list using its current text search; it does not introduce an alternate mutation path.
- Refreshes its snapshot when the authenticated user, role, or active branch changes.
- Shows a distinct error state if the inventory-health endpoint fails instead of presenting an API error as an empty inventory.

## Related authorization correction

During review, `GET /api/reports/top-products` was found to return `SUM(total) AS revenue` to every dashboard role, while the Dashboard rendered the value regardless of the financial-detail policy. This batch changes the API projection and UI so revenue is queried/rendered only when `canViewFinancialDetails(role)` is true. Non-financial roles receive product name and units sold only.

## Tests added

- Pure classification tests: zero, configured low threshold, exact/over-60-day coverage, slow-moving date boundary, no-history behavior, invalid/future dates.
- API tests: branch-one data, owner-selected branch, local-admin branch override denial, legacy null-product-ID name matching, role access, financial-field absence, and read-only behavior.
- Regression test: Top Products revenue is available to authorized financial roles and absent for staff.
- Electron interaction test: staff do not see top-product revenue, inventory signals render, and the product action navigates to the existing Products search.

## Acceptance and merge gate

- [ ] Run all backend tests successfully.
- [ ] Run Electron frontend interaction tests successfully.
- [ ] Build the production frontend successfully.
- [ ] Pass both dependency audits and CodeQL.
- [ ] Build and upload Windows installer and portable package.
- [ ] Review branch/role data boundaries and the sales name-fallback query.
- [ ] Update this document with actual CI run IDs and review outcome before merge.

## Known limitations

- Overstock is a 60-day coverage heuristic, not a purchase-order recommendation; no lead-time, supplier delivery, or target-stock fields currently support a stronger planning model.
- A product with no sales history is left unclassified for movement; do not treat this as evidence of healthy demand.
- Candidate list is capped at 50 items and the Dashboard shows at most ten; full filtering/pagination is not added in this batch.
- Legacy product-name matching can only be as reliable as the existing product identity data; non-null sale product IDs are always preferred.
