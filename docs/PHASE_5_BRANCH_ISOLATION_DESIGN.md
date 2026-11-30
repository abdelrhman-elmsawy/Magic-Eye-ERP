# Phase 5 — Multi-Branch Data Isolation

**Status:** Implementation merged to `main` through PR #15 on 2026-11-30. Automated verification passed. Actual installed-database legacy mapping remains a separate owner-controlled rollout task.  
**Merge commit:** `c8698713b7cd10910f9845ca72ea7e7bf0fbb8a8`  
**Implementation head:** `92cfb80786157d882db48c7112d97de5658f13ea`  
**Baseline:** `main` at `24de2cb7a2fd94e8be526ef3a881c2503a3d13be`

## 1. Verified current-state findings

At the Phase 5 baseline, users.branch_id existed but operational tables did not carry branch ownership, API queries were not consistently scoped, the branch selector stored a local display value, and operational Socket.IO events were broadcast globally.

The implementation has since added nullable ownership columns, a server-resolved request branch, branch-scoped operational APIs, a server-approved selector, and authenticated branch Socket.IO rooms. The original findings above describe the baseline, not the current branch state.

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

An owner-only branch administration workspace now provides counts and paginated previews (up to 100 rows per page), explicit multi-table ID selection, a target branch selector, and a bounded assignment action (maximum 500 records per operation). The service creates a database backup before the assignment transaction, only updates rows still marked unassigned, records the mapping in the activity log, and rolls back the full operation on missing rows or cross-branch relationship conflicts.

No assignment is inferred from the current user's branch, the old localStorage selector, names, or record IDs. Unassigned records remain excluded from normal branch-scoped operational results until explicitly assigned.

## 5. Required implementation sequence

1. **Schema foundation — implemented:** branch registry, nullable ownership columns, indexes, integrity guards, and non-destructive migration tests.
2. **Branch context — implemented:** resolve an active branch from the authenticated database user; only owner/superadmin may select another active branch.
3. **API isolation — implemented:** branch scope applied to core lists, details, searches, dashboards, customer history, reports' data sources, mutations, direct-ID access, and reversals. Backup and system metadata endpoints are owner-only; database stats are scoped.
4. **Transactional relationships — implemented:** same-branch product/customer/supplier constraints enforced by SQLite triggers and exercised through branch-scoped transactional workflows.
5. **Administration — implemented:** owner-only branch creation/editing/activation, user branch assignment controls, local administrator boundaries, and a branch management screen.
6. **Legacy assignment — implemented:** owner-only paginated preview, explicit mapping, backup, transaction, audit record, and relationship validation.
7. **Realtime isolation — implemented:** authenticated Socket.IO branch rooms for operational events; global system setting updates are deliberately classified as application-wide.
8. **Frontend integration — implemented:** server-backed branch selector, owner-only selection, API branch header for owner/superadmin only, branch-aware Socket.IO reconnect, stale request cancellation, and branch-keyed caches.
9. **Verification — completed and merged:** final-head backend/frontend CI, CodeQL, Windows installer/portable packaging, dependency audit, and file-backed legacy upgrade/integrity/backup/restore regression fixture all passed. The fixture used a synthetic disposable database, not the actual installed shop database.

## 6. Acceptance criteria

- A user cannot read, change, delete, reverse, search, export, or infer another branch's records by changing a URL, query, body, ID, or header.
- All business writes are stamped by the server with the resolved branch ID.
- Related product/customer/supplier records are validated in the same branch within the same transaction.
- Dashboard totals, charts, reports, low-stock alerts, and search are branch-scoped.
- Socket events reveal no other branch's activity.
- Existing records and relationships are byte-for-byte/value-preserved by the schema migration and remain explicitly unassigned until approved.
- A copied pre-upgrade SQLite database can migrate and pass PRAGMA integrity_check.
- No branch-isolation work is merged until all critical route and integration tests pass.

## 7. Remaining rollout risks

- A copied pre-upgrade SQLite database still needs to be upgraded in a disposable fixture, checked with `PRAGMA integrity_check`, and exercised through backup/restore before release.
- Existing operational rows intentionally remain `branch_id=NULL` until an owner reviews and explicitly assigns them; branch-scoped users will not see those unassigned rows.
- Legacy assignment has not been run against live data. The owner must review previews and target-branch choices before any production mapping.
- Products, customers, and suppliers are branch-owned in this release; globally shared catalogs require a separate explicit data model and authorization design.
- The application-wide settings model remains global and owner-only by design.


## 8. Current-head verification evidence

Verified on final implementation head `92cfb80786157d882db48c7112d97de5658f13ea` (2026-11-30):

- Backend test suite: **185 passed, 0 failed**.
- File-backed legacy startup migration, integrity, and backup/restore fixture: **passed**.
- Frontend production build: **passed**.
- Root and backend dependency audits: **0 known vulnerabilities**.
- GitHub CodeQL workflow: **passed**.
- Windows installer and portable package build steps: **passed**; artifact upload completed successfully.
- CI workflow run: [46364212306](https://github.com/abdelrhman-elmsawy/Magic-Eye-ERP/actions/runs/46364212306).
- CodeQL workflow run: [46364212394](https://github.com/abdelrhman-elmsawy/Magic-Eye-ERP/actions/runs/46364212394).
- Merged to `main` by PR #15 as commit `c8698713b7cd10910f9845ca72ea7e7bf0fbb8a8`.

The fixture used a synthetic disposable database and does not authorize or perform mapping of the actual installed shop data. Review legacy previews and rehearse mapping on a disposable copy of the real database before production rollout.
