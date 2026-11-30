# Phase 5 — Multi-Branch Data Isolation

**Status:** In progress  
**Working branch:** feature/phase-5-multi-branch-isolation  
**Baseline:** main at 24de2cb7a2fd94e8be526ef3a881c2503a3d13be

## 1. Verified current-state findings

The repository currently has a users.branch_id field, but the operational tables do not carry branch ownership. The authenticated request user includes branch_id, while the product, sales, purchase, customer, supplier, installment, dashboard, and search routes issue direct SQL queries without a branch predicate.

The existing src/components/BranchSelector.js stores a display value in localStorage. It is not integrated into MainLayout's data-loading flow and cannot be treated as an authorization boundary.

Socket update helpers currently broadcast through application-wide Socket.IO events. Those events must be partitioned by branch as part of the rollout.

## 2. Ownership model

The following records are branch-owned:

| Data | Ownership rule |
|---|---|
| Products and stock | One branch owns a product and its stock balance |
| Sales | Same branch as the sold product; customer link, when present, must be same-branch |
| Purchases | Same branch as the purchased product; supplier link, when present, must be same-branch |
| Customers | One branch owns customer identity and its local history |
| Suppliers | One branch owns supplier identity and purchase history |
| Installments | Same branch as its customer and related financial history |
| Activity logs | Branch-scoped for operational actions; security/system events may remain global by explicit classification |
| Users | Assigned to one active branch; owner-controlled roles may administer multiple branches |
| Settings | Application-wide until a separately justified branch-specific setting is introduced |

This first isolation pass uses branch-owned master data rather than silently making products, customers, or suppliers globally shared. A later shared-catalog feature would need an explicit data model and permissions.

## 3. Authorization rules

- owner and superadmin are the only cross-branch roles.
- admin remains a full administrator inside its assigned branch; full-admin UI/API permissions do not imply cross-branch data access.
- manager, cashier, storekeeper, accountant, and staff are restricted to their server-resolved branch.
- For non-global roles, any branch ID sent by the renderer is ignored or rejected; the server uses the branch assignment loaded from the authenticated user record.
- Global roles may select only an existing active branch. A write must resolve to one concrete branch; implicit multi-branch writes are forbidden.
- Direct-ID reads, updates, deletes, reversals, aggregate reports, exports, search, and related-record lookups must all enforce the same rule.
- Product/customer/supplier relationships must not cross branch boundaries.

## 4. Legacy-data policy

**No historical operational record is automatically assigned to a branch.**

The additive schema foundation:
- Creates a branch registry and the default Main Branch row because the existing schema already defaults users to branch_id=1.
- Creates inactive Unverified branch #N placeholders for non-default branch IDs already used by accounts, without inventing their names.
- Adds nullable branch_id columns and indexes to operational tables.
- Leaves every existing product, sale, purchase, customer, supplier, installment, and log row unassigned (branch_id=NULL).
- Adds database guards against references to unknown/inactive branches and cross-branch links when a new record has an explicit branch.

The next setup workflow must give an authorized owner a dry-run inventory of unassigned records and explicit assignment controls. The assignment must be transactional, backed up, auditable, and repeatable only for still-unassigned rows. No assignment is inferred from the current user's branch, the old localStorage selector, names, or record IDs.

Until the legacy mapping is completed, unassigned records must not leak into branch-scoped results. A controlled owner-only migration workspace is required so the data can be reviewed and assigned without making the normal branch APIs global.

## 5. Required implementation sequence

1. **Schema foundation:** branch registry, nullable ownership columns, indexes, integrity guards, and non-destructive migration tests.
2. **Branch context:** resolve an active branch from the authenticated database user; add an explicit, validated branch-selection mechanism for owner/superadmin.
3. **API isolation:** scope every list, detail, search, dashboard, report, export, and mutation query; use affected-row checks to avoid IDOR.
4. **Transactional relationships:** enforce same-branch product/customer/supplier relationships and protect stock reversal paths.
5. **Administration:** create/update/deactivate branches, validate user assignments, and prevent disabling a branch that still has active users or unassigned dependencies.
6. **Legacy assignment:** owner-only preview, mapping, backup, transactional assignment, audit record, and post-migration verification.
7. **Realtime isolation:** branch Socket.IO rooms and global owner subscription rules.
8. **Frontend integration:** API-driven branch list, branch selector, branch-aware data refresh, and clear setup/review states.
9. **Verification:** integration coverage for every resource, cross-branch direct-ID attempts, admin boundaries, owner cross-branch access, migrations, backup/restore, and Windows packaging.

## 6. Acceptance criteria

- A user cannot read, change, delete, reverse, search, export, or infer another branch's records by changing a URL, query, body, ID, or header.
- All business writes are stamped by the server with the resolved branch ID.
- Related product/customer/supplier records are validated in the same branch within the same transaction.
- Dashboard totals, charts, reports, low-stock alerts, and search are branch-scoped.
- Socket events reveal no other branch's activity.
- Existing records and relationships are byte-for-byte/value-preserved by the schema migration and remain explicitly unassigned until approved.
- A copied pre-upgrade SQLite database can migrate and pass PRAGMA integrity_check.
- No branch-isolation work is merged until all critical route and integration tests pass.

## 7. Known high-risk areas

- Sale and purchase reversals mutate products as well as transaction rows.
- Customer profiles aggregate linked sales/installments and must scope both the parent and child data.
- Dashboard caches must include the resolved branch in their cache key.
- User administration currently accepts caller-provided branch_id; this must be validated against the branch registry and the actor's cross-branch authority.
- Socket.IO notifications are currently global.
- Current branch selector is not connected to authenticated server context.
