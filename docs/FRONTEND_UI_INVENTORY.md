# Frontend UI and CSS Inventory

**Snapshot:** `main` at `94f7cedeb0a3e8e6c894b169e15d136739203825` (2026-12-02).  
**Purpose:** Record the current frontend structure before targeted UI/UX work. This is a source inventory, not a claim that every screen has passed visual or manual accessibility acceptance.

## Runtime and composition

- `src/index.js`: React root, boot-time theme/language settings, global event handling, and root error boundary.
- `src/App.js`: authentication bootstrap, Arabic/English direction, theme preference, router selection (`HashRouter` in Electron and `BrowserRouter` in browser development), and an application/router error boundary.
- `src/layouts/MainLayout.js`: authenticated application shell, sidebar, topbar, branch selection, app data hooks, socket sync, route-level error boundary, and invoice presentation.
- `src/routes/AppRoutes.js`: lazy-loaded screens and page-level role guards.
- `src/api.js` and `src/socket.js`: HTTP client and live synchronization clients.

## Screens and shared components

### Main ERP screens

`Dashboard`, `Products`, `Sales`, `Purchases`, `Customers`, `Suppliers`, `Users`, `Installments`, `Reports`, `SettingsPage`, `BranchManagement`, and `AlertsPanel`.

### Shared shell, navigation, and operational UI

`Sidebar`, `Topbar`, `BranchSelector`, `GlobalSearch`, `NotificationBell`, `OnlineUsers`, `LiveClock`, `ThemeToggle`, `SplashScreen`, and `VoiceAlert`.

### Charts, invoices, and export helpers

`DashboardCharts`, `SalesChart`, `MonthlyLineChart`, `ProfitPieChart`, `InvoiceModal`, `ThermalInvoice`, `ExportExcelButton`, `ExportReportButton`, `BulkSelectionToolbar`, and `SavedSearches`.

### Shared UI primitives in `src/components/ui`

| Component | Responsibility |
|---|---|
| `PageHeader` | Consistent page title, eyebrow, description, and action slot |
| `StatCard` | KPI card with optional accent color and icon |
| `SkipLink` | Keyboard skip-to-main-content link |

The shared semantic surface/table/stat classes live in `src/styles.css`; they are not separate React components. The directory currently contains three standalone primitives, so new shared controls should be added only when repeated screen patterns justify them.

## Context, hooks, services, and utilities

- **Context:** `ToastContext`.
- **Hooks:** `useAccessibleDialog`, `useAppData`, `useCrudActions`, `useSocketSync`.
- **Services:** customer, installment, invoice, product, purchase, report, supplier, and user services.
- **Utilities:** branding, dates, selected-row export, localization, money, numbers, permissions, phone, strings, and theme.

## Dialog, feedback, and error recovery

- `useAccessibleDialog` provides focus entry/restoration, Escape handling, and Tab focus containment for adopting dialogs.
- Existing invoice, CRUD, and payment dialogs use the shared accessibility lifecycle where integrated; do not assume every legacy confirmation surface has been migrated.
- `ToastProvider` centralizes success, error, warning, and info messages, with live-region announcements and dismiss controls.
- There are three nested error-recovery scopes: the React root in `src/index.js`, the router/application tree in `src/App.js`, and lazy route content in `MainLayout.js`. They catch at different boundaries; consolidation should wait until recovery behavior is explicitly tested, not be done as a cleanup-only rewrite.
- Loading feedback exists at app bootstrap, route lazy-loading, branch/data loading, and search loading. Empty/error handling remains screen-specific rather than a single shared state component.

## CSS and theme inventory

- Primary stylesheet: `src/styles.css` (991 lines at the snapshot).
- Tailwind configuration: root `tailwind.config.js`; PostCSS uses Tailwind, Autoprefixer, and production CSS minification.
- The stylesheet contains 33 distinct custom-property names across the legacy root theme and the newer semantic app theme; there are two `:root` declarations and repeated light-theme declarations. The two token sets partially overlap and later declarations can override earlier ones.
- The newer semantic system defines canvas/surface/text/brand/status/sidebar/radius/shadow/content-width variables and classes such as `app-page`, `app-page-header`, `app-surface`, `app-toolbar`, `app-stat-card`, `app-sidebar-item`, `app-table-surface`, and `app-data-table`.
- Legacy global rules still style bare inputs, selects, textareas, buttons, cards, and fixed Tailwind utility classes. Light mode also uses broad class-attribute selectors to translate legacy fixed colors.
- Responsive behavior is defined through Tailwind utilities and explicit 1100px, 768px, and 640px breakpoints. Reduced-motion handling appears in the global and later semantic sections; print styles are defined for invoices/reports.
- RTL is driven by the document's `dir` attribute. The newer app shell uses logical properties in several places, while older screen-level positioning and spacing rules remain mixed with physical left/right classes.

## Test and acceptance coverage

- The maintained frontend interaction harness lives under `tests/frontend` and runs in Electron. It covers shared search, saved searches, selection/export, report filters, alert freshness/role masking, and legacy-branch preflight interactions.
- Backend regression tests live under `backend/test`; the current main tree contains 52 test files.
- Phase 16 final-head CI passed 270/270 backend tests, the production build, root/backend dependency audits, Windows backend/Electron tests, installer/portable builds, package-content verification, SHA-256 manifest generation, and CodeQL.
- CI coverage does not replace manual Windows acceptance. Fresh install/upgrade, printer output, file-dialog behavior, Windows display scaling, screen-reader checks, and real backup ACL/recovery rehearsal remain unrecorded manual gates.

## Evidence-led follow-up priorities

1. Consolidate duplicate theme/token declarations only after visual regression coverage exists for dark/light and Arabic/English.
2. Replace broad fixed-utility light-mode overrides incrementally with semantic classes; verify every affected screen before removing legacy rules.
3. Identify repeated form, empty-state, loading, and error patterns before adding more UI primitives.
4. Keep each page's role/branch behavior and financial redaction unchanged during visual refactors.
5. Record the manual desktop acceptance evidence separately; never mark it passed from source inspection or CI alone.
