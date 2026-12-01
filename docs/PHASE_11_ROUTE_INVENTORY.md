# Phase 11 — API route and boundary inventory

## Snapshot

Reviewed against the Phase 10 mainline commit `e7d4e3fd85a036e97c978127616265d8d3169a23` and the Phase 11 branch created from it.

The server mounts 12 route modules. The list below is an inventory of route declarations and visible middleware, not a claim that every branch/role/data projection has already been fully verified.

## Mounted route modules

| Mount | Declared route families | Visible route-level controls |
|---|---|---|
| `/api/auth` | POST login, GET verify/me, POST change-password/logout | Login limiter/required-field validation; authenticated session endpoints |
| `/api/branches` | GET list, POST create, PATCH update, GET legacy summary/preview, POST legacy assign | Auth; owner-only controls for branch registry and legacy assignment; branch mapping includes backup and immediate transaction |
| `/api/products` | GET list/barcode lookup/detail, POST create, PUT stock/update, DELETE | Auth + branch context + product resource; admin/page gates on mutations |
| `/api/sales` | GET list, POST sell, DELETE reversal | Auth + branch context; sales resource/page policy; admin gate on reversal |
| `/api/purchases` | GET list, POST create, DELETE reversal | Auth + branch context; purchase resource/page policy; admin gate on mutations |
| `/api/customers` | GET list/detail/unlinked history, POST create/link history, PUT update, DELETE | Auth + branch context; customer resource/page policy; full-admin gate for history linking; admin gate for edit/delete |
| `/api/suppliers` | GET list/detail, POST create, PUT update, DELETE | Auth + branch context; supplier resource/page policy; admin gate on mutations |
| `/api/users` | GET list, POST create, PUT update/password, DELETE | Auth + branch context + full-admin policy |
| `/api/installments` | GET list/active, POST create, PUT payment, DELETE | Auth + branch context; installment resource/page policy; admin gate for create/delete |
| `/api/reports` | GET stats, sales-purchasing performance, chart, top products, inventory health, collections, low stock | Auth + branch context + dashboard resource; additional sales/purchases/products resource checks where required |
| `/api/search` | GET product/customer/supplier/all/quick search | Auth + branch context; per-resource authorization on dedicated and aggregated search paths |
| `/api/system` | GET/PUT settings, POST reset settings, GET backup/backups/health/system-info/activity/db-stats | Auth; owner-only global settings/backup/system information; branch context + full-admin for activity and DB stats |

## Cross-cutting observations

- Server middleware applies Helmet/CSP, CORS allowlisting, compression, request IDs, API no-store behavior, JSON/urlencoded body limits, API rate limiting, and request logging.
- Authentication reloads current user/role/session state from SQLite. Branch-scoped modules use server-resolved branch context.
- Sales and purchase write/reversal paths use immediate SQLite transactions. Installment payment delegates to the transactional payment helper. User creation uses an immediate transaction after password hashing. Legacy branch assignment backs up before its immediate transaction.
- `/uploads` is mounted as an Express static directory without route-level authentication. No upload route or multipart middleware was found in the route modules inspected. The full renderer and persisted-setting reference trace is still required before changing this compatibility surface.
- The standalone `backend/middleware/logger.js` is not imported by `backend/server.js`; the active server uses its own inline finish-event logger. Do not modify the unused middleware as though it were the active request logger.
- Known-account authentication events were previously written without `branch_id`, making login/password/logout events invisible to the branch-filtered activity endpoint. This was fixed and merged through PR #30 by attributing known-user events to the user's database-backed branch; unknown/ambiguous usernames remain unassigned.
- `GET /api/system/backup` creates a backup (a state-changing operation on a GET route). The owner-only restriction exists; no frontend caller was found in the Settings screen reviewed. Keep the method compatibility question open until the full app call-site search is completed.
- The backup inventory initially resolved its directory independently from the database backup helper. This was fixed and merged through PR #30: both now use the canonical directory derived from the actual SQLite path, with a regression test where `APP_DATA_DIR` and `DB_FILE` differ.
- Owner settings update and reset previously wrote multiple keys without a transaction. Both now use one immediate transaction, with injected-failure rollback coverage; this fix was merged through PR #30.

## Remaining route-audit checks

- [ ] Verify each route's exact role matrix against `rolePolicy` and `authorizeResource`, including all mutation methods.
- [ ] Verify ID-based access and branch isolation for every detail, update, delete, reversal, and nested-history route.
- [ ] Verify all financial projections and error responses for every role.
- [ ] Trace all frontend calls to `/uploads` and all logo/attachment setting values; inspect packaged app-data path behavior.
- [ ] Inspect cookie transport, SameSite/Secure behavior, CORS and CSRF assumptions for browser-hosted mode.
- [ ] Inspect activity/error logs for sensitive values and verify the active logger's lifecycle behavior.
- [ ] Extend tests only after a concrete gap is established.

## Non-findings / do not change without evidence

- The existence of an unauthenticated static mount alone does not prove a data leak if no sensitive/user-controlled files are stored there; inspect its callers and contents policy first.
- The standalone logger middleware's finish/close behavior is not evidence of a production duplicate-log defect because it is not mounted by the current server.
- A CI Windows package build does not establish manual install, upgrade, printer, file-dialog, or restore correctness.
