# Phase 9 — Batch 4: Frontend interaction regression

## Purpose

Add real renderer-side interaction coverage for the workflows delivered in Phase 9 without introducing a second browser runtime or adding packages that are not already present in the committed lockfile.

## Runner

- Uses the repository's existing Electron, React 18, and Vite 7 dependencies.
- Starts a dedicated Vite test page and a small in-memory HTTP fixture for global-search results.
- Runs the test page in a hidden Electron BrowserWindow with `contextIsolation: true`, `nodeIntegration: false`, and a narrowly scoped test-only preload bridge.
- Reports structured pass/fail results to the Electron main process and exits non-zero on any failure or timeout.
- CI executes the runner on the Windows packaging job after `npm ci`.

## Automated interaction coverage

- Saved searches: save, apply, delete, and branch-key isolation.
- Bulk selection toolbar: current-page selection callback, export enablement/action, and clear callback.
- Reports: custom date range interaction, row filtering, and staff profit-column suppression.
- Global search: Ctrl/Cmd+K focus, asynchronous result loading from an isolated fixture, ArrowDown, Enter selection, and Escape.
- Arabic RTL saved-search action label.

## Data and security isolation

- The runner does not start the ERP backend and does not open a production or user SQLite database.
- Global search uses an ephemeral in-memory HTTP fixture on localhost with synthetic product/customer records.
- Saved-search tests clear and use the test renderer's isolated localStorage profile.
- The test-only preload exposes only a result-reporting function; it does not expose filesystem, shell, or application APIs.
- The runner uses a dedicated test BrowserWindow and does not modify the packaged application's Electron entry point.

## Run locally

Requires the supported Node.js version and dependencies installed from the committed lockfile:

```powershell
npm ci
npm run test:frontend
```

## Acceptance and remaining manual checks

A green automated run does not replace manual Windows/Electron checks. Continue to record the checklist in `docs/PHASE_9_DESKTOP_VERIFICATION.md`, including actual installed-app branch/user switching, role changes, RTL/LTR layout, print preview, CSV opening in Excel, and restart/database persistence.

Do not mark Phase 9 complete until CI passes, all manual checks are recorded, and the final role/branch isolation review finds no unresolved high-severity issue.
