# Phase 12 — Desktop usability, accessibility, and UI consistency

## Goal

Make the existing ERP interface more reliable and comfortable for daily desktop work without changing business rules, financial calculations, branch ownership, or user permissions.

Phase 12 is an incremental quality pass over the current React/Electron application. Preserve the established visual identity and existing screen workflows; do not perform a speculative redesign or replace the component stack.

## Confirmed starting observations

- The application has semantic page-header, stat-card, surface, table, and sidebar styles, but legacy screen-specific utility classes remain in use.
- Global CSS contains multiple generations of root tokens and broad light-theme utility overrides; changes must be incremental and regression-tested in both themes.
- Responsive navigation is split between state and overlays in MainLayout and a second independent mobile state/overlay inside Sidebar. This creates competing ownership of the same navigation drawer and is a priority interaction to consolidate.
- The existing global focus-visible outline and reduced-motion preference are useful foundations, but the full keyboard/focus path, accessible names, dialog behavior, contrast, and RTL/LTR layout still need systematic coverage.
- The frontend Electron interaction runner exists and should be extended rather than replaced.

## Workstreams

### 1. App-shell navigation and keyboard access
- Establish one source of truth for mobile sidebar open/close state.
- Ensure the mobile navigation has accessible names, expanded state, a labelled navigation landmark, Escape-to-close, and predictable focus behavior.
- Add a skip-to-main-content link and a stable main landmark.
- Verify keyboard-only navigation and avoid hover-only interaction cues.

### 2. Forms, dialogs, and feedback
- Inventory shared form, confirmation, modal, and toast patterns.
- Standardize labels, descriptions, required/invalid state, focus entry/return, Escape behavior, and disabled/loading feedback.
- Preserve existing workflows and avoid changing destructive-action semantics without tests.

### 3. Visual consistency and theme resilience
- Consolidate semantic tokens gradually; do not remove legacy classes until every caller is migrated.
- Audit light/dark theme contrast, table density, status colors, focus rings, and empty/loading/error states.
- Ensure responsive layouts work at narrow desktop window sizes and common Windows scaling settings.

### 4. RTL/LTR and localization
- Verify Arabic RTL and English LTR for navigation, tables, forms, dialogs, charts, icons, and directional controls.
- Replace physical left/right positioning in shared components with logical properties where safe.
- Keep translated labels and accessible names in the selected language.

### 5. Regression and release evidence
- Extend the existing Electron interaction runner for keyboard, navigation, focus, theme, and RTL/LTR behavior.
- Run backend tests unchanged unless UI work exposes a backend contract issue.
- Require frontend build, Electron interaction tests, dependency audits, CodeQL, and Windows installer/portable packaging on the same PR head.
- Keep manual Windows scaling, keyboard-only, screen-reader spot checks, printer, and file-dialog checks separate from automated CI.

## Initial implementation batch

**Batch 1 — App-shell accessibility and navigation ownership**

Acceptance criteria:
- Mobile sidebar open/close is controlled by one state owner, with no nested independent drawer states.
- Both the topbar menu trigger and sidebar controls operate the same drawer.
- Drawer has an accessible label/state, Escape closes it, and selecting a destination closes it.
- Main content has a stable landmark and a keyboard-accessible skip link.
- Add Electron interaction tests for menu open/close, Escape, navigation selection, and skip-link target.
- Verify no desktop navigation regression at wide viewport sizes.

## Explicit non-goals

- No changes to ERP calculations, stock movements, sales/purchases/installment semantics, role policy, or branch data.
- No broad CSS rewrite or removal of legacy utility classes without call-site evidence.
- No new UI library or component framework.
- No claim of WCAG conformance without a full audit and assistive-technology verification.
- No production database changes.

## Dependencies and carry-over

Phase 11 PR #30 is merged. Its remaining manual release and detailed security-review items remain tracked in docs/PHASE_11_SECURITY_DATA_INTEGRITY.md and docs/PHASE_11_ROUTE_INVENTORY.md; Phase 12 does not close or waive them.
