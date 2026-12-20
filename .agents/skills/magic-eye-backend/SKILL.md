---
name: magic-eye-backend
description: Use when changing Express routes, backend services, validation, authentication, authorization, branch-scoped queries, exports, or financial data projections.
---

# Magic Eye backend workflow

## Read first

- `AGENTS.md`
- The affected route and its service, validator, middleware, and backend tests
- `backend/middleware/branchContext.js`
- `shared/rolePolicy.json`
- `backend/utils/money.js` for monetary behavior

## Workflow

1. Trace the route from request parsing through authentication, role policy, validation, business transaction, logging, and response projection.
2. Resolve branch scope from authenticated server context. Treat body, query, local storage, and client-selected IDs as untrusted input.
3. Validate types, ranges, related-record ownership, state transitions, and duplicate submissions on the server.
4. Put related document, stock, payment, and future journal effects in one SQLite transaction. Return stable errors without leaking SQL, paths, tokens, or private fields.
5. Apply financial redaction and resource-level authorization before serializing responses or generating exports.
6. Add tests for permitted roles, denied roles, cross-branch references, invalid input, atomic rollback, and the successful workflow.

## Guardrails

- UI hiding does not replace API authorization.
- Do not trust a branch ID supplied by the client or pass privileged raw database rows to the UI.
- Use existing validation, audit, and money helpers where applicable.

## Completion evidence

Report the route and role matrix tested, branch isolation cases, transaction behavior, and response fields that are intentionally omitted.
