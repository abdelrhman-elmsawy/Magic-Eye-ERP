---
name: magic-eye-testing
description: Use when adding or reviewing backend, frontend, migration, security, or release tests for Magic Eye ERP workflows.
---

# Magic Eye testing workflow

## Workflow

1. Identify the user-visible workflow and its data, role, branch, and failure boundaries before choosing the test level.
2. Use synthetic or disposable SQLite databases. Keep test fixtures isolated and clean them up without touching application data.
3. Cover successful behavior, invalid input, unauthorized access, cross-branch access, duplicate requests, rollback, and history/reversal as applicable.
4. Prefer observable assertions on API responses, persisted state, exports, accessibility, and keyboard behavior over implementation-detail assertions.
5. Run `npm test`, `npm run test:frontend`, and `npm run build` for broad changes. Run backend tests serially; simultaneous backend/frontend runs can contend over temporary test resources.
6. For desktop packaging, run `npm run dist` and `npm run verify:windows-packages`.

## Guardrails

- Do not weaken a test to make a change pass or depend on network services unless the test explicitly verifies that integration.
- Do not report skipped or unrun tests as passed.
- Add tests when the change or user request requires verification; keep them scoped to meaningful behavior.

## Completion evidence

Record the exact commands, pass/fail counts, key scenarios, environment limitations, and any manual tests still needed.
