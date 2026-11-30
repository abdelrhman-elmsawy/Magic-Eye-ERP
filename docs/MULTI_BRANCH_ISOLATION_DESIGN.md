# Multi-Branch Data Isolation — Architecture and Migration Design

**Status:** Design baseline only. No schema migration, data reassignment, or runtime branch filtering is included in this document's commit.

**Tracking issue:** [#8 — Implement real multi-branch data ownership and API isolation](https://github.com/abdelrhman-elmsawy/Magic-Eye-ERP/issues/8)

## 1. Executive conclusion

The current application is not multi-branch isolated. A `users.branch_id` value exists, but operational records do not carry branch ownership and route queries are not scoped to the authenticated user's branch. The current BranchSelector is a standalone label selector that stores a string in localStorage; it is not mounted by MainLayout and does not change API data context.

Adding a nullable `branch_id` column to several tables is not a complete solution. Products have branch-specific stock and potentially branch-specific price/cost, customer and supplier identities may be shared while their activity is branch-specific, and cross-branch relationships must be rejected even when a caller knows another record's numeric ID.

The safest target is a **shared master-data layer + branch-owned operational data + branch-specific inventory**, with server-approved branch context and an explicit legacy-record reconciliation process.

## 2. Current-state audit (verified from main at 24de2cb)

### Identity and branch context
- `users.branch_id` exists and is returned by authentication.
- User creation and update currently accept a renderer-supplied `branch_id`; the value is normalized numerically but is not checked against a branch registry or branch membership.
- There is no `branches` registry table or membership table.
- `auth.js` copies the user's `branch_id` into `req.user`, but does not validate that the branch exists or that the user may access it.
- `BranchSelector.js` accepts labels/names, stores the selected **string** in localStorage, and calls a component callback. The component is not imported by `MainLayout.js`, `Sidebar.js`, or the active app route shell. It currently has no server-approved branch ID or API context.

### Operational tables
The core SQLite schema currently creates:
- `products`: catalog attributes plus price, cost price, stock quantity, and minimum quantity in one row. `name` and `barcode` are globally unique.
- `sales`: optional product/customer IDs, customer/product names, quantities and monetary amounts, creator, timestamp.
- `purchases`: optional supplier/product IDs, names, quantities and monetary amounts, timestamp.
- `customers`: customer identity/contact details.
- `suppliers`: supplier identity/contact details.
- `installments`: customer ID/name, phone, product name, total/paid/remaining and term.
- `logs`: user/action/details/IP/time; no branch ID.
- `settings`: a global key/value table; no branch key.
None of the six operational tables above has branch ownership today.

### Existing relationships and workflows
- Sales and installments may reference `customers.id`; customer identity migration links only provable legacy identities and leaves ambiguous records unlinked.
- Sales and purchases reference products, but also retain product names for historical display/fallback.
- Purchases reference suppliers by optional ID and supplier name.
- Installment payment currently updates `paid` and `remaining` on the installment row inside an immediate transaction; there is no separate append-only installment payment ledger table.
- Product deletion and purchase/sale reversal check cross-record history using product IDs and fallback names.
- Dashboard, reports, global search, quick search, customer/supplier profiles, and list/lookup routes all read operational tables. Every one of these paths needs branch-aware semantics, not just the list endpoints.
- Socket.IO update events are emitted with application-wide `io.emit` calls today; a future branch model must prevent one branch's updates from refreshing or disclosing another branch's data.

## 3. Proposed target domain model

The following is a design proposal, not an applied migration.

### A. Branch registry and membership

`branches`
- `id`: immutable integer primary key.
- `code`: immutable unique business code.
- `name`: display name; mutable without changing identity.
- `status`: active/archived.
- `created_at`, `updated_at`.

Seed branch ID 1 as the configured primary branch only after the owner confirms the business label. Existing `users.branch_id` can remain the user's default/home branch during a compatibility period.

`user_branch_access`
- `user_id`, `branch_id`, `is_default`, `created_at`.
- Unique pair `(user_id, branch_id)`.
- The current `users.branch_id` is the legacy default assignment; it may seed the initial membership only after confirming that the referenced branch exists.
- A user may access only branches in this table unless the explicit cross-branch rule below applies.

Keep role capability separate from branch membership. Being an Admin or Manager must not silently imply access to every branch.

### B. Shared product catalog and branch inventory

Do not duplicate a product row per branch. The present `products` row mixes master data and stock/pricing, and its global unique constraints on name/barcode make naïve row duplication unsafe.

Target:
- `products` remains the shared catalog identity (name, barcode, category, descriptive attributes).
- `branch_inventory` stores `branch_id`, `product_id`, branch selling price, cost price, quantity, minimum quantity, active flag, and timestamps.
- Unique `(branch_id, product_id)`; add indexes for branch + product lookup and branch + low-stock queries.
- Historical sale/purchase lines must carry a concrete `branch_id` and reference the product. If inventory item identity is needed for price/cost snapshotting, add an immutable reference to the branch inventory record or retain explicit sale/purchase line snapshots.
- Product catalog visibility can be shared, while stock, availability, cost, selling price, low-stock alerts and inventory valuation are always branch-scoped.

Existing `products.price`, `cost_price`, `quantity`, and `min_quantity` must not be dropped or overwritten in the first migration. They are legacy values until an authorized reconciliation step creates the relevant branch inventory row.

### C. Shared identities with branch associations

Customer and supplier identities can be reused by more than one branch, but operational history must stay branch-local.

Proposed association tables:
- `branch_customers(branch_id, customer_id, created_at)`.
- `branch_suppliers(branch_id, supplier_id, created_at)`.

A branch sees a customer/supplier only when an association exists. A shared identity may be explicitly linked to multiple branches; that must not make its other-branch sales, purchases, balances or notes visible.

Sales, purchases and installment contracts carry a required branch ID for new writes. Their customer/supplier associations and related IDs must be checked against the same branch context.

The owner must decide whether newly created customers/suppliers are private to the current branch by default, or automatically shared. The safer initial default is private to the current branch, with an explicit authorized share/link action.

### D. Branch-owned operational records

Add branch ownership to at least:
- sales
- purchases
- installments
- logs/audit events
- any future installment payment, stock movement, cash drawer, return, transfer or expense ledger

For new writes, branch ID is derived only from authenticated server-approved context. A body-supplied `branch_id` must never choose the target branch. Reject mismatched branch IDs explicitly rather than silently ignoring them.

For relationships such as sale-to-product/customer and purchase-to-product/supplier, enforce same-branch membership using database constraints where practical and transactional server checks/triggers where SQLite migration constraints require it.

### E. Financial ledger and settings
- The current installment payment path updates aggregate balances in-place and has no separate payment table. A branch rollout should introduce an append-only `installment_payments` ledger before enabling cross-branch financial reports. Every payment row should include branch, installment, amount in cents/decimal-safe representation, timestamp, actor, and reversal linkage. Contract totals should be reconciled against that ledger.
- Keep truly global settings (license/system settings) separate from branch-specific operational settings (receipt header, address, printer defaults, currency where allowed). Use a dedicated branch settings table rather than changing the current `settings(key PRIMARY KEY)` semantics in-place.
- Tag audit logs with branch context. System-level events may have a null/global scope and remain full-admin only.

## 4. Server-approved branch context

Introduce one middleware after authentication:

1. Determine the requested branch ID from a documented request header or server session context. Never trust a branch label.
2. Validate that the branch exists and is active.
3. Validate that the user is a member of that branch.
4. For ordinary branch users, no membership means 403; do not silently fall back to branch 1.
5. Owner/Superadmin cross-branch access is explicit and auditable. A concrete branch is still required for every write.
6. Read-only all-branch aggregates, if needed, are separate endpoints and limited to the approved cross-branch roles.
7. Attach the resolved branch context to `req.branch` / `req.branchId`; routes use this server-derived value only.

Recommended initial global privilege:
- Owner/Superadmin: may select an active branch explicitly and may use a separate read-only all-branch reporting scope.
- Admin/Manager and operational roles: only branches in `user_branch_access`.
- Do not infer cross-branch permission from `fullAdmin` or `operationsAdmin`; add a dedicated capability to the canonical role policy only after the business rule is approved.

## 5. Frontend and realtime behavior

- Replace the label-only BranchSelector contract with server data containing `id`, `code`, `name`, and membership metadata.
- Mount it in MainLayout only after the backend branch context endpoint is in place.
- On change, call the authenticated branch-context endpoint, wait for server confirmation, then reset all branch-scoped app state and reload data.
- Do not use a localStorage branch string as authorization. Persist only a server-confirmed branch ID as a user experience preference.
- Include the resolved branch ID in the AppData cache key and all request contexts.
- Emit operational Socket.IO events to `branch:<id>` rooms. Join rooms only after membership validation; never broadcast branch-specific business updates globally.
- Cross-branch owner views use a separate explicit room/scope and must not be the default.

## 6. Legacy data and migration safety

**No automatic assignment of historical operational records is approved by this design.**

A safe rollout is staged:

### Stage 0 — inventory and backup
- Work only on disposable copies of user databases.
- Record table counts, ID ranges, min/max timestamps, duplicate names/barcodes, existing user branch IDs, orphan IDs, and current financial/stock totals.
- Generate a pre-migration backup and verify it can be opened/restored.
- Export a read-only legacy ownership report; do not modify any record.

### Stage 1 — additive registry
- Add `branches`, `user_branch_access`, branch settings/association scaffolding as approved.
- Validate `users.branch_id` values before creating memberships.
- Do not populate branch IDs on products, sales, purchases, customers, suppliers or installments.

### Stage 2 — nullable ownership columns
- Add nullable branch ownership fields and supporting indexes in a backward-compatible migration.
- Keep legacy rows null/unassigned.
- Branch-scoped user queries must not return null/unassigned records.
- An owner-only reconciliation screen/API may list unassigned records with counts and linked-history context, but may not move them without an explicit assignment action.

### Stage 3 — owner-approved mapping
- Produce a mapping manifest (table, record ID, proposed branch, evidence, approval actor, timestamp).
- Evidence such as `sales.created_by` and the creator's current branch can be a review hint, not automatic proof: a user may have moved branches since the event, and purchase/product/customer history has no complete creator trail.
- Product/customer/supplier mapping must consider all related sales, purchases, installments and names; conflicting history must be resolved, not split silently.
- Require explicit owner approval for each mapping batch and preserve the manifest as audit evidence.

### Stage 4 — dual validation and cutover
- Apply approved mappings to a copied database in a single migration transaction or bounded resumable batches with migration journal.
- Verify row counts, foreign-key checks, stock by branch, sale/purchase totals, installment balances, customer/supplier relationships, and historical report totals against the pre-migration baseline.
- Test restart/interruption and restore the pre-migration backup to prove rollback.
- Only then enable branch-scoped reads/writes for production rollout.

### Stage 5 — cleanup
- Keep the legacy/unassigned reconciliation path until the owner confirms zero unresolved records or explicitly accepts a retained archive scope.
- Remove old product stock/price columns or obsolete compatibility paths only in a later release after a verified upgrade.

## 7. Required test matrix

At minimum, disposable-database HTTP integration tests must prove:

- A Branch A user cannot list, search, read by ID, look up by barcode, export, mutate or delete Branch B records.
- Changing a URL ID, query parameter, payload branch ID, header or localStorage value cannot bypass membership checks.
- A user with membership in A and B can switch only after server validation; the AppData cache and Socket.IO rooms change with the confirmed context.
- A user cannot create a sale in A using a product/customer/inventory record from B.
- A user cannot create a purchase in A using a supplier/product from B.
- Customer/supplier shared identity does not expose other-branch history.
- Sale/purchase reversal restores only the matching branch's stock.
- Installment payments and reports are branch-local and reconcile to the ledger.
- Global search, dashboards, charts, low-stock, top products, customer/supplier profiles, unlinked customer history, logs, exports and real-time notifications all respect branch context.
- Owner/Superadmin selected-branch actions are audited; all-branch read-only views cannot be used for writes.
- Unassigned legacy rows never leak into a regular branch view and remain unchanged until approved.

## 8. Decisions required before implementation

The following are business rules, not safe code guesses:

1. **Legacy record mapping:** should all existing single-branch records be explicitly assigned to the initial Main Branch in an owner-approved migration, or should they remain unassigned until manual mapping?
2. **User membership:** is a user assigned to exactly one branch, or may a user be a member of several branches?
3. **Product model:** proposed shared catalog + per-branch inventory/price/cost. Confirm this matches how the business wants product identity and stock to work.
4. **Customer/supplier sharing:** private by default with an explicit share action is proposed. Should some records be globally shared automatically?
5. **Cross-branch administration:** proposed Owner/Superadmin explicit branch selection and read-only all-branch reporting; all writes require one selected branch. Confirm whether Admin should remain branch-bound.
6. **Installment ledger:** approve adding an append-only payment ledger before branch-level financial reporting is enabled.

Until these decisions are approved, this phase remains design-only. Issue #8 must remain open and the product must not be described as multi-branch isolated.
