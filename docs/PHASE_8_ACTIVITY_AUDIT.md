# Phase 8 — Branch-scoped Activity Audit

## Scope

This batch surfaces the existing operational activity log in the Users administration screen. It does not create a second audit store or change the business workflows that write the records.

## API

- `GET /api/system/activity` uses the authenticated user, the server-resolved branch context, and the full-administrator role gate.
- Results are filtered by the resolved `branch_id`; an owner or superadmin may select an active branch through the existing branch header.
- Search covers username, action, and details. An exact action filter and bounded pagination are supported (default 10, maximum 50).
- The response omits IP addresses and returns only log identity, actor, action, details, and timestamp.
- Distinct action filters are derived from the same branch-scoped query.

## Data-safety decisions

- No branch ID is accepted from a query parameter or request body.
- Existing historical log rows with `branch_id IS NULL` remain unassigned and are not displayed. Their branch ownership is not inferred from the current branch of a user who may have moved.
- Product, sales, and purchase activity writers now pass the authenticated request's resolved branch ID, so new records from those workflows become visible in the correct branch.
- Application-wide system events (such as a global backup or settings reset) remain outside this branch activity feed.
- The batch adds no database migration, new table, deletion, or modification of business records.

## Verification

Automated tests cover branch isolation, owner branch selection, local-admin branch-switch denial, full-admin access control, action/text filters, pagination caps, and omission of IP addresses.

Manual Windows/Electron checks still recommended:
- Verify the activity panel refreshes after changing branch as an owner.
- Confirm a local administrator only sees their assigned branch.
- Confirm the panel remains usable in Arabic RTL and English LTR.
