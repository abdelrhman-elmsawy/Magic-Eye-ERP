---
name: magic-eye-frontend
description: Use when changing React screens, navigation, forms, tables, responsive behavior, accessibility, localization, or print/export interfaces in Magic Eye ERP.
---

# Magic Eye frontend workflow

## Read first

- `AGENTS.md`
- `src/App.js`, the affected page, shared components, and the service/API module it uses
- `src/utils/localization.js` and the active preference/direction behavior
- Relevant tests under `tests/frontend/`

## Workflow

1. Reuse the established page shell, design tokens, form/table patterns, permission helpers, and API services before adding abstractions.
2. Keep business validation and financial totals authoritative on the backend; the UI should display server-confirmed results.
3. Translate every new label, message, empty state, error, and accessible name in English and Arabic. Check RTL and LTR with realistic content.
4. Check keyboard order, focus return, Escape behavior, accessible names, status announcements, reduced motion, small-screen layout, and print/export output when affected.
5. Add or update interaction tests that cover user-visible behavior, permissions, loading, failure, and saved state.

## Guardrails

- Do not add inert controls or mock dashboard values.
- Do not use presentation state as authorization or source of truth.
- Avoid expanding already large page components when a focused component or service fits existing conventions.

## Completion evidence

Report the pages and languages checked, keyboard/accessibility cases exercised, and the frontend interaction results.
