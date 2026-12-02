# Phase 12 — Desktop usability, accessibility, and UI consistency

## Goal

Complete a full usability and accessibility quality pass over the existing React/Electron ERP while preserving its established visual identity, workflows, financial calculations, role policy, branch ownership, and database contracts.

Phase 12 is delivered as one consolidated phase and one completion PR. Internal engineering sequencing does not create separate user-facing batches or partial phase-completion claims.

## Scope and acceptance criteria

### App shell and navigation
- [x] One owner controls the mobile navigation drawer.
- [x] Navigation has accessible labels/state, Escape-to-close, focus entry/containment/return, and destination-close behavior.
- [x] A keyboard skip link targets the main-content landmark.
- [x] Electron interaction tests cover the navigation lifecycle.

### Forms, dialogs, and feedback
- [x] Product, customer, supplier, user, installment, purchase, standard invoice, and thermal invoice dialogs use semantic modal-dialog roles and accessible names.
- [x] Dialogs move focus inside on open, contain Tab/Shift+Tab, close on Escape, and restore focus to the opener.
- [x] Operational search and form inputs with placeholder-based naming expose explicit accessible names; unlabeled select controls in the covered workflows are named.
- [x] Toast notifications announce non-error status politely and errors assertively; dismiss controls have accessible names.
- [x] Shared controls expose visible keyboard focus, invalid state, and disabled state without changing validation or business rules.
- [x] Electron regression tests cover invoice dialog focus/keyboard lifecycle and toast announcements; shared dialog hook is reused by operational form dialogs.

### Visual consistency and theme resilience
- [x] Shared dialog and toast surfaces use responsive sizing and logical positioning.
- [x] Focus, invalid, disabled, and reduced-motion states use shared semantic styling.
- [x] Preserve existing dark/light theme tokens and legacy component classes; avoid unverified global redesigns.
- [ ] Complete manual contrast and Windows display-scaling review across all operational screens.

### RTL/LTR and localization
- [x] Shared toast positioning and dialog sizing use CSS logical properties so they follow the document direction.
- [x] Accessible dialog and navigation labels are present for the shared surfaces covered by automated tests.
- [ ] Complete manual Arabic RTL and English LTR review for every module, including long labels, tables, charts, and printer previews.

### Regression and release evidence
- [x] Extend the existing Electron interaction runner rather than replacing the test stack.
- [x] Pass backend tests, frontend production build, root/backend dependency audits, CodeQL, Electron interaction tests, and Windows installer/portable packaging on the consolidated Phase 13 verification head (8b06730, PR #34).
- [ ] Record manual Windows keyboard-only, screen-reader spot checks, window scaling, printer, and file-dialog checks.

## Explicit non-goals
- No changes to ERP calculations, stock movements, sales/purchases/installment semantics, role policy, branch data, or schema.
- No speculative redesign, component-library replacement, or broad legacy CSS removal.
- No claim of WCAG conformance without a complete audit and assistive-technology verification.
- No production database changes.

## Carry-over
Phase 11 manual Windows installation/upgrade, printer, file-dialog, backup/recovery, route/security reviews, and Phase 9 desktop verification remain separate release gates. Phase 12 does not waive or mark them complete.
