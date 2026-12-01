# Phase 7 — Global search and navigation

## User problem

The previous topbar search filtered only the products already loaded in the renderer. Its result buttons did not perform navigation, so customers, suppliers, sales, purchases, and installment records could not be found from one place.

## Scope of this batch

- Provide one debounced global search experience in the topbar for products, customers, suppliers, sales, purchases, and installments.
- Reuse the authenticated `GET /api/search/all/:q` endpoint and the server-resolved branch context.
- Preserve the shared role/resource policy for every result category.
- Add purchase search using identifying fields only; do not add purchase totals, unit prices, or cost fields to the purchase search projection.
- Open the destination module and pass the search term into that module's existing list filter.
- Support keyboard focus with Ctrl/Cmd+K, arrow-key selection, Enter to open, and Escape to dismiss.
- Support Arabic/English labels and mirrored input controls for RTL.

## Search contract

- Queries shorter than two non-whitespace characters do not issue a request.
- Requests are debounced by 250 ms and cancelled when the query changes or the component unmounts.
- Each permitted resource group is limited by the server and rendered as a compact result list.
- The backend, not the renderer, determines which result categories the authenticated role may access.
- Every query is scoped to the current branch by `branchContext`; the renderer does not supply an arbitrary branch identifier for staff.
- Search results are descriptive hints. They do not replace page/resource authorization on the destination route.

## Navigation behavior

Selecting a result opens its module (Products, Customers, Suppliers, Sales, Purchases, or Installments) and pre-fills that module's existing list filter with the searched term. This batch does not add a separate record-detail route or a new detail modal.

## Regression coverage

- Direct product and customer search tests exercise the corrected branch and keyword SQL parameter bindings.
- Supplier search remains covered through an authorized storekeeper role.
- Global search tests verify cashier/storekeeper category restrictions and purchase-result field minimization.
- CI continues to run the full backend suite, frontend production build, dependency audits, Windows packaging, and CodeQL.

## Manual release checks

A real Windows/Electron pass remains required for:
- Ctrl/Cmd+K focus and Escape dismissal.
- Arrow-key selection and Enter activation.
- Arabic RTL and English LTR alignment.
- Narrow desktop window layout and result-list scrolling.
- Empty, slow, cancelled, and failed search responses.
- Branch changes and role changes while the application is open.
- Confirmation that selecting a result opens the expected module with the expected filter text.
