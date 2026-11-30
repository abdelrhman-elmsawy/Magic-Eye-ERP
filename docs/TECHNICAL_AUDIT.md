# Magic Eye ERP — Technical Audit

## Baseline and method

- Repository: `abdelrhman-elmsawy/Magic-Eye-ERP` (private).
- Branch reviewed: `main`.
- Baseline commit: `39a57511a6f30926249cea78edb2a7b4aee484b5` (24 November 2026).
- Runtime stack: React 18, Vite 7, Tailwind 3, Express 4, better-sqlite3 13, Socket.IO 4, Electron 45; Node.js `>=22`.
- Review method: repository metadata, root/backend manifests, project README, Electron main/preload, React entry/app/layout/routes/styles, selected services/hooks/utilities, backend server/database/middleware/routes/migration/tests, and CI/CodeQL workflows.
- This is an initial audit pass. It does not claim every source file or every business workflow has been exhaustively reviewed.

## Health snapshot

| Dimension | Initial assessment | Evidence / qualification |
|---|---|---|
| Architecture | Established modular monolith | Clear frontend, backend, Electron, route, service, hook, and utility boundaries |
| Data safety | Promising foundations; high verification priority | SQLite WAL/FK, migration support, customer identity safeguards, backup test |
| Authentication | Several sound controls observed | DB-backed role and token-version checks; route-level authorization still needs matrix testing |
| Electron isolation | Good baseline controls | Context isolation, sandbox, no renderer Node integration, narrow preload |
| Frontend maintainability | Mixed | Lazy routes/services/hooks exist; several broad screen components and cross-cutting localization observer need deeper review |
| Styling system | Partially centralized | CSS variables exist, but Tailwind and global/component CSS consistency needs a full audit |
| Automated testing | Useful backend baseline | Node test suite exists; frontend interaction/E2E coverage not established by this pass |
| CI/release | Strong foundations | Test/build/audit and Windows packaging workflows exist; branch trigger coverage needs review |

## Confirmed strengths

1. Existing project is not a blank prototype: it has distinct domain modules and a working desktop/backend separation.
2. Renderer privilege boundary is deliberately constrained.
3. Authentication checks current database state and session version.
4. SQLite WAL and foreign-key enforcement are enabled.
5. Customer identity migration avoids guessing when legacy names are ambiguous and protects financial history from deletion.
6. The test suite includes authentication, backup, origin, identity, installment payment, money, route loading, and admin authorization cases.
7. CI includes dependency audits, frontend build, and Windows package generation.

## Initial findings and investigation queue

### Resolved in this branch — inconsistent initial language fallback

- Baseline `src/index.js` initialized language to Arabic while `src/App.js` independently initialized it to English when no preference existed.
- Updated `src/App.js` to use Arabic as its fallback, matching the existing boot behavior in `src/index.js` and preserving any saved user preference.
- Verification still required: run the production build and test first launch with empty localStorage in browser and Electron. This change has not yet been runtime-tested.

### Medium — duplicate top-level error-boundary wrapping

- `src/index.js` wraps `App` in an ErrorBoundary.
- `src/App.js` also wraps its router tree in an ErrorBoundary.
- This may be intentional for different recovery scopes, but the boundary responsibilities/fallback UX are not documented.
- Next action: decide whether the inner boundary is needed and document/test recovery behavior before removing or moving it.

### Medium — localization via live DOM mutation

- `src/App.js` observes the rendered subtree with a MutationObserver and applies Arabic translations to added nodes and selected attributes.
- This is a broad cross-cutting mechanism; it can conflict with component-owned copy, accessibility labels, dynamic values, and React updates if translation mapping is not carefully scoped.
- Next action: inventory translation coverage and migrate high-traffic screens to explicit message keys incrementally; retain behavior until parity is proven.

### Medium — Electron hardware acceleration disabled globally

- `electron.js` calls `app.disableHardwareAcceleration()`.
- This may be a deliberate compatibility workaround, but it can increase rendering cost for charts/animations and should not be removed without testing target hardware.
- Next action: capture startup/render performance and document the original compatibility reason; test opt-in hardware acceleration on representative Windows devices.

### Medium — duplicated styling configuration surface

- Root and backend package/config directories both contain Tailwind/PostCSS-related configuration, while the renderer has a substantial global stylesheet and Tailwind utilities.
- Next action: determine whether backend configs are actively used or historical packaging artifacts before consolidating; do not delete based on naming alone.

### High — business workflow verification still incomplete

- Domain routes and screens exist, but this pass did not trace all mutation paths end-to-end.
- Next action: build testable workflow maps for POS, purchasing, inventory, customer financial history, installments, role/branch scope, and reporting before changing core business logic.

## Verification status

- Repository and file reads: completed for the initial scope above.
- Local application execution: not performed; this GitHub connection provides repository operations, not a local Windows runtime.
- Backend tests: not executed in this session.
- Vite build: not executed in this session.
- Windows installer/portable build: not executed in this session.
- No test or build is reported as passing without execution evidence.

## Phase 1 — confirmed defect fixed in this branch

### Critical — installment contract creation used invalid SQL

- The INSERT column list contained JavaScript expressions (`fromCents(totalCents)`, etc.) instead of SQLite column names, and the bound values referenced an undefined `remaining` variable.
- Corrected the column list to `total`, `paid`, and `remaining`; converted validated integer-cent values to decimal amounts in the bound parameter list.
- Added `backend/test/installmentCreate.test.js` to exercise the authenticated HTTP endpoint, persisted monetary balances, and rejection of an initial payment above the contract total.
- The change is committed to the isolated feature branch. Automated execution is still pending; no passing test claim is made until CI reports a result.

## Immediate next actions

1. Run CI for the feature branch and repair any failures caused by the new regression test or the current branch state.
2. Continue backend route authorization and financial transaction review.
3. Complete frontend component/UI inventory and CSS/token review.
4. Add focused regression tests for any further confirmed workflow defects.
5. Start larger UI improvements only after the baseline and affected workflows are captured.
