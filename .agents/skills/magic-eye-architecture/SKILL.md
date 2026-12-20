---
name: magic-eye-architecture
description: Use when planning or changing cross-module Magic Eye ERP architecture, choosing reusable patterns, or reviewing whether a proposed rewrite is necessary.
---

# Magic Eye architecture workflow

## Read first

- `AGENTS.md`
- `docs/ERP_TRANSFORMATION_AUDIT.md`
- `docs/AL-RAWDA-FEATURE-PARITY.md` for parity work
- The relevant route, page, service, schema, and test files named by the audit

## Workflow

1. Trace the current user action through React, API, authorization, business rules, SQLite writes, and the resulting reports or print output.
2. Identify existing shared components, middleware, service functions, policies, and migration patterns before proposing new ones.
3. Record the smallest design that supports the requested workflow and preserves current behavior. Keep the React/Vite, Express, SQLite, Socket.IO, and Electron stack.
4. Separate technical choices from accounting, tax, costing, or document-policy decisions that need an owner decision. Do not invent those policies.
5. For cross-module changes, write down affected data, role checks, branch scope, reversals, migration behavior, tests, and release checks before implementation.

## Guardrails

- Do not treat a page, marketing description, or existing report as proof that the full workflow exists.
- Keep existing APIs and stored records compatible where possible; use additive migrations for new domains.
- Do not add a parallel implementation when an existing shared path can be extended safely.
- Keep global, activity, branch, and future warehouse scopes explicit in both the model and queries.

## Completion evidence

Document the decision and affected files. Link the decision to tests that exercise the full workflow and report any unresolved product policy separately.
