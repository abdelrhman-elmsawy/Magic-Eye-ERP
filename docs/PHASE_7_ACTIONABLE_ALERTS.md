# Phase 7 — Actionable operational alerts

## User problem

The Alerts Center showed low-stock and pending-installment warnings, but users had to leave the alert and manually find the related item. Dismissed alert IDs were also stored in one shared localStorage key, so two users or two branches with overlapping numeric record IDs could affect one another's dismissed state.

## Behavior

- Low-stock and out-of-stock alerts open Products and prefill the product list search.
- Pending-installment alerts open Installments and prefill the customer search.
- Topbar notification items provide the same drill-down action.
- A drill-down is displayed only when the current role has access to the destination page. Resource-level access alone does not grant page access.
- The active branch and authenticated user determine the local dismissal-storage namespace.
- Dismissed state remains local to the current desktop profile; no backend event or business-data mutation is created.

## Data and security boundaries

- Alerts continue to derive from the existing branch-scoped, resource-authorized product and installment collections already loaded by the application.
- No new endpoint, database table, financial projection, or server permission is introduced.
- Alert navigation carries only a search string in router state; destination page/resource authorization still runs normally.
- The destination mapping is centralized in `shared/alertNavigation.mjs` and covered by Node tests.

## Verification

Automated tests cover stock/finance destination mapping, missing/unknown destinations, and dismissal-key separation by user and branch.

A real Windows/Electron interaction pass remains required for:
- Opening stock and installment rows from both the topbar and Alerts Center.
- Confirming inaccessible destinations do not show an Open record action.
- Dismissal persistence after reload and isolation after switching accounts/branches.
- Arabic/English labels, keyboard focus, and narrow desktop window layout.
