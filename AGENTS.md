# Magic Eye ERP — Repository Guidance

## Product and architecture

- Maintain the existing React/Vite, Express, SQLite, Socket.IO, and Electron application. Do not replace the stack or rebuild working modules without source-backed evidence that a change is needed.
- Treat the SQLite database as customer business data. Never reset, overwrite, or inspect an installed production database. Use synthetic or disposable fixtures for workflow validation.
- Read `docs/ERP_TRANSFORMATION_AUDIT.md` and `docs/AL-RAWDA-FEATURE-PARITY.md` before ERP-domain changes. Treat feature presence as incomplete until the full UI → API → rules → database → accounting/inventory effect → tests path is verified.
- Read the most relevant `.agents/skills/magic-eye-*/SKILL.md` workflow when it adds task-specific value; project skills supplement, and never override, this guidance.

## Data, accounting, and authorization

- Keep branch ownership server-resolved through `backend/middleware/branchContext.js`. Do not trust branch IDs from request bodies, query parameters, or local storage. Add new scoped resources to backend authorization and isolation tests.
- `shared/rolePolicy.json` is the shared role/page/resource policy. Enforce permissions on the backend; frontend visibility and financial redaction do not replace server checks.
- Use `backend/utils/money.js` integer-cent helpers for monetary calculations. Do not calculate posted totals independently in frontend and backend.
- Keep related stock, document, payment, and future journal effects in one SQLite transaction. Preserve source IDs and audit history; correct posted financial records with linked reversal/adjustment events rather than silently overwriting history.
- Make schema changes additive and versioned. Back up before data migration, preserve ambiguous legacy rows for owner review, and do not infer historical branch, payment, tax, or accounting data.

## Security and desktop boundaries

- Preserve Electron context isolation, sandboxing, disabled renderer Node integration, and the narrow preload API. Keep IPC and external navigation additions explicit and minimal.
- Keep secrets and local databases/backups out of packaged artifacts and Git. Validate CORS, route authorization, upload paths, and sensitive field projections on the server.
- Review third-party skills, tools, scripts, licenses, data flows, and permissions before installation. Do not run autonomous security tools against production or real customer data.

## Frontend and localization

- Preserve role-aware UI behavior and Arabic/English RTL/LTR support. New user-visible strings must be translated and checked in both directions.
- Use existing services, shared components, hooks, permission helpers, and design tokens where they match the workflow. Avoid expanding oversized screens when a small domain component or service is clearer.
- Keep accessibility labels, focus behavior, keyboard interaction, reduced motion, and print/export output in scope for UI changes.

## Verification and Git

- Run targeted regression tests, then the relevant broader checks: `npm test`, `npm run test:frontend`, and `npm run build`. For release/package changes, also run Windows package verification and inspect the generated package contents.
- The root package requires Node.js `>=22.12.0` for `@electron/asar` v4.
- Do not report a check as passed unless it ran against the exact current change. Distinguish automated checks from manual Windows, printer, backup/restore, and accessibility acceptance.
- The active user-provided project workflow requires direct work on `main`, with no feature branches or pull requests. Before changes, inspect `git status`, current `main`, and `origin/main`; preserve unrelated work. Commit and push only verified requested work.
- Update current documentation when source behavior changes. Label stale evidence as historical and record the exact commit for new test/release evidence.
