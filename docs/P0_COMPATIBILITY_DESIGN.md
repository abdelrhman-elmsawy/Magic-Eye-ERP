# P0 Compatibility Design — Before Accounting and Inventory Migrations
**Date:** 2026-12-06  
**Target branch:** `feature/enterprise-erp-expansion`  
**Baseline:** Magic Eye ERP 6.0.1, commit `5876e1324f3e6c2f3470ae54bc97b3640f216b22`  
**Status:** Design proposal only — no production schema changes authorized or performed.

## 1. Decisions that must be settled before implementation

| Concern | Current verified behavior | Required design decision |
|---|---|---|
| Product identity | `products.name` and `products.barcode` are table-level UNIQUE constraints; API duplicate checks include `branch_id`. | Define whether names/barcodes are unique per branch or per company. The existing branch model strongly suggests per-branch identity, but this requires owner/product-policy confirmation. |
| Money | Core money columns use SQLite REAL. Selected JS paths convert to integer cents; SQL aggregates and other paths still use REAL. | Standardize a money boundary and decide whether persisted integer minor units can be introduced additively, with legacy REAL compatibility. |
| Sales/purchase reversal | Current DELETE routes restore selected operational values and physically delete source rows. | Preserve source documents and represent reversal/cancellation as linked, immutable events/documents. Define legacy endpoint compatibility. |
| Inventory | Product-level quantity is updated directly by sale/purchase operations. | Define warehouse scope, stock movement types, negative-stock policy, and costing method before building inventory valuation. |
| Accounting | No double-entry accounting tables/posting engine found in inspected schema. | Establish accounting policies (accounts, periods, posting, rounding, currency, source mapping) before linking operational events. |

## 2. Product uniqueness migration plan (not yet implemented)

### 2.1 Why a normal index is insufficient

The original `CREATE TABLE products` statement declares:
- `name TEXT UNIQUE NOT NULL`
- `barcode TEXT UNIQUE`

Those table constraints create SQLite autoindexes. Adding a new `UNIQUE(branch_id, name)` index does not remove the old global unique constraints. Therefore the API check or an additional composite index alone cannot enable duplicate product names/barcodes in different branches.

### 2.2 Preconditions

Before writing the migration:
1. Inspect `PRAGMA table_info(products)`, `PRAGMA index_list(products)`, `PRAGMA index_xinfo(...)`, `PRAGMA foreign_key_list(...)`, and all triggers/indexes in `sqlite_master` on disposable fixtures representing supported legacy schema versions.
2. Count and report duplicates by normalized name and by barcode within each branch, including NULL/empty barcode behavior.
3. Identify every code path and import/export that treats name or barcode as a global identifier.
4. Define normalization/collation explicitly. Existing application checks use `LOWER(name)`; SQLite's built-in `NOCASE` is ASCII-oriented and may not implement the desired Arabic normalization/case policy.
5. Confirm whether barcode is unique per branch, per company, or globally. Do not silently assume.

### 2.3 Migration shape after policy approval

- Use an explicit, versioned migration and a verified pre-migration SQLite backup.
- Rebuild the products table only if the existing table constraints cannot be safely removed by supported SQLite operations. Recreate every known column, required default, check, index, and trigger from a canonical schema definition.
- Preserve all product rows and IDs exactly. Preserve unknown/legacy columns only through an explicit schema compatibility strategy; never silently drop them.
- Create scoped unique indexes only after preflight confirms no collisions under the chosen normalization:
  - candidate: unique normalized name within branch;
  - candidate: unique non-empty barcode within branch, with a partial index so multiple NULL/empty values follow the chosen policy.
- Validate row counts, IDs, key values, stock balances, indexes, triggers, and foreign-key checks before marking migration applied.
- Make the migration transactional where SQLite permits. If table rebuild or foreign-key handling requires special sequencing, implement and test the exact procedure with WAL, foreign_keys, crash/restart and rollback scenarios.
- If preflight finds collisions, abort without changing business data and provide a deterministic owner-facing conflict report.

### 2.4 Required tests

- Fresh database gets the intended scoped constraints.
- Legacy database with no duplicates migrates and preserves all rows/IDs/columns/values.
- Same normalized product name can be created in two different branches if policy confirms per-branch identity.
- Same barcode can be created in two different branches if policy confirms per-branch identity.
- Duplicate name/barcode within one branch is rejected even under concurrent API requests.
- NULL/empty barcode behavior matches policy.
- Existing sale/purchase product references remain valid.
- Migration is idempotent.
- Injected failure at each rebuild stage leaves the old schema/data usable.
- Backup restore returns the exact pre-migration state.
- Arabic names and case/normalization edge cases match the documented policy.

## 3. Money migration plan (not yet implemented)

### 3.1 Avoid a blind REAL-to-INTEGER conversion

The existing schema contains REAL columns for price, cost, totals, profit, installment balances, and payment history. A safe transition must account for historical values with floating-point residue, current SQL aggregates, exports, UI formatting, and external API payloads.

### 3.2 Proposed compatibility boundary

- Keep API/UI monetary values in the existing major-unit format (e.g. EGP) during the compatibility phase.
- Introduce a single tested money module for parse, validation, arithmetic, rounding, formatting, and conversion to/from minor units.
- Use integer minor units internally for all new financial calculations and journal lines.
- Add explicit `*_minor` integer columns or new normalized ledger tables rather than changing the meaning/type of existing REAL columns in place.
- Define currency code and exponent at company/accounting policy level. EGP currently implies two minor-unit digits, but the model should not hardcode two digits if multi-currency may be added.
- Do not use SQLite REAL arithmetic as the authoritative source for posted journal balances.
- Reconcile legacy REAL amounts to minor units using a documented rounding rule and produce exception reports before accepting migration.

### 3.3 Required tests

- Decimal edge cases (0.1 + 0.2, 0.10 / 3, negative reversals, large safe amounts).
- Legacy REAL residues normalize deterministically.
- All posted journal lines balance exactly in integer minor units.
- API compatibility returns the expected major-unit values.
- Reports and exports match the reconciled source totals.
- Overflow, unsupported precision, and invalid input fail closed.

## 4. Document reversal and posting lifecycle

Proposed target lifecycle for future documents:

1. Draft — editable, no ledger impact.
2. Posted — immutable business document; posting transaction creates linked stock/accounting events.
3. Reversed — original remains visible; a separate reversal references the original and records actor, timestamp, reason, and exact compensating lines.
4. Voided — only for eligible drafts; posted documents cannot be silently deleted.

Posting must be transactional and idempotent. A repeated request with the same idempotency key/source document must not double-post. Reversal must be idempotent and cannot exceed or repeat the original posted quantities/amounts. Permissions and reason codes must be explicit.

Legacy `DELETE` endpoints need a compatibility transition plan: initially preserve current behavior only for historical/non-posted records where safe, then route new posted records through reversal operations. No silent breaking change to old installations.

## 5. CI validation policy

The workflow was updated on this branch so pushes to `feature/enterprise-erp-expansion` run the Linux test/build/audit job and the Windows package job. The exact commit must be checked for run status; a trigger being configured is not evidence that checks passed.

No CI result is considered passed until the run for the exact branch head completes successfully. Main's historical green runs are not substitutes.

## 6. Explicit non-goals for this design pass

- No live or installed database is opened, copied, migrated, or modified.
- No production schema migration is implemented in this document.
- No account balances, tax rates, due dates, warehouse ownership, or legacy branch ownership are inferred.
- No accounting reports are generated from sales/profit aggregates and presented as ledger statements.
- No changes are made to `main`.

## 7. Gate to implementation

Implementation may begin only after:
- product identity scope is approved;
- money precision/currency policy is documented;
- reversal semantics and compatibility are agreed;
- migration preflight/backup/rollback tests are designed;
- exact-head CI is green.

Until then, this document is a proposal and must not be interpreted as permission to run migrations on a shop database.
