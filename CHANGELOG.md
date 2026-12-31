# Changelog

## [7.5.2] - 2026-12-31

Security patch release following v7.5.1 resolving all open Dependabot and `npm audit` vulnerabilities across production and build dependencies.

### Security & Dependencies
- Upgraded runtime `ws` (`8.23.0 → 8.23.4`) across root and `/backend` lockfiles to resolve 4 High WebSocket DoS advisories (`GHSA-rx28-c24h-x234`, `GHSA-w7p6-25gg-jppr`, `GHSA-8862-65x6-997w`, `GHSA-25qv-j4h4-x525`).
- Upgraded `vendor/tar-compat` and `tar8` (`8.0.4 → 8.2.3`) to close GitHub Dependabot alerts `#9`, `#11`, and `#13` (`CVE-2026-162092`, `CVE-2026-162009`, `CVE-2026-162093`), verified with `backend/test/tarCompatibility.test.js`.
- Tightened `minimatch` override (`>=7.0.0 <11.0.31` → `^11.0.31`) across root and `/backend` to close Dependabot alert `#12` (`CVE-2026-162207`) and `GHSA-69rp-mmxg-f33g`.
- Upgraded dev/build dependencies `js-yaml` (`^4.3.3`, resolving `GHSA-2xrw-5p2q-h55j`), `glob` (`^15.0.20`, resolving `GHSA-ph72-6qx5-m2gq` and `GHSA-w4g8-mp59-hhc3`), and root `nodemon` (`^3.1.15`), reaching `0` vulnerabilities across full root, production, and backend audits.
- Updated release version references across `package.json`, `package-lock.json`, `backend/package-lock.json`, `electron.js`, `README.md`, `SECURITY.md`, and `site/index.html` to `7.5.2`.

---

## [7.5.1] - 2026-12-29

Dependency security and CI/CD maintenance release following v7.5.0.

### Security & Dependencies
- Upgraded Electron runtime (`45.4.1 → 45.8.2`) incorporating upstream Chromium security backports.
- Updated root minor/patch dependencies: `express-rate-limit` (`^8.7.6`), `socket.io` / `socket.io-client` (`^4.8.4`), `react-router-dom` (`^7.18.8`), `react-qr-code` (`^2.2.0`), and `autoprefixer` (`^10.7.1`).
- Updated `/backend` dependencies (`express-rate-limit` `^8.7.6`, `express-slow-down` `^3.1.1`, `node-cron` `^4.6.2`, `socket.io` `^4.8.4`, `nodemon` `3.1.15`) and tightened the `minimatch` override (`>=7.0.0 <11.0.8` → `^11.0.8`) to resolve `GHSA-g3hv-75wg-m249` and `GHSA-c859-jr93-m5j4` with `0` audit vulnerabilities.
- Updated SHA-pinned GitHub Actions across `.github/workflows/ci.yml`, `codeql.yml`, and `pages.yml` (`actions/download-artifact` `v8.0.2`, `softprops/action-gh-release`, `github/codeql-action`, `actions/configure-pages`, `upload-pages-artifact`, `deploy-pages`).
- Updated release version references across `package.json`, `package-lock.json`, `backend/package-lock.json`, `electron.js`, `README.md`, `SECURITY.md`, and `site/index.html` to `7.5.1`.

---

## [7.5.0] - 2026-12-28

Major release introducing Clean-Slate First-Run Setup, Hybrid Cloud Web SaaS + Desktop Monthly Licensing, Security/IDOR hardening, and full Desktop UI/Theme/Billing QA fixes.

### Added
- **Clean-Slate First-Run Setup Wizard:** Fresh Windows Installer and Portable installations boot with an empty, isolated SQLite database (with Portable data stored in sibling `MagicEyeData`) and guide the owner through `/setup` (`GET /api/setup/status`, `POST /api/setup/initialize`) to configure company name, currency, initial branch, admin credentials, and optional starter Chart of Accounts. Added owner-only `POST /api/system/factory-reset` with pre-reset backup.
- **Hybrid Cloud Web SaaS + Database-per-Tenant SQLite:** Added Central Control Plane (`backend/saas/controlPlaneDb.js`), isolated per-tenant SQLite LRU manager (`backend/saas/tenantDbManager.js`), AsyncLocalStorage tenant routing (`backend/db.js`, `backend/saas/tenantContext.js`), self-service tenant registration (`/signup`), billing console (`/billing`), and Platform Admin console (`/platform-admin`).
- **Dual Payment Gateways & Ed25519 Offline Desktop Leases:** Added Paymob Egypt adapter (HMAC-SHA512), Paddle Billing v2 & Lemon Squeezy adapters (HMAC-SHA256), manual transfer activation (`backend/saas/payments/billingService.js`), and offline-verifiable Ed25519 desktop license leases (`backend/saas/licenseService.js`, `desktop/licenseVerifier.js`, `POST /api/saas/license/activate-local`).
- **Cloud Deployment Artifacts:** Added `Dockerfile`, `docker-compose.yml`, `.env.saas.example`, `docs/SAAS_ARCHITECTURE.md`, and updated `site/index.html` with bilingual EGP/USD SaaS plans and release download links.

### Security
- Resolved GitHub Dependabot alert #8 (`GHSA-26pv-57r2-4g6r`) by upgrading `axios` to `^1.23.0`.
- Enforced strict cross-branch IDOR checks across `commercialDocumentRoutes`, `subledgerRoutes`, `financeOpsRoutes`, `manufacturingRoutes`, and `warehouseRoutes`.
- Hardened encrypted backup management (`backend/db.js`, `backend/routes/systemRoutes.js`) with plaintext cleanup on `.db.enc` creation, verified staged restore, and Settings UI download/restore support; retired legacy `backend/import-all.js`.
- Verified `0` open CodeQL and Dependabot alerts (linear-time slug normalization, router-level rate limiting on tenant/SaaS routes, split setup status/init rate limits).

### Fixed
- Fixed `ReferenceError: getHomePage is not defined` in `src/pages/LoginPage.js` and enabled `accountant` access to `<AccountingReports />` in `src/components/Reports.js`.
- Fixed Light ↔ Dark mode toggle desync in `src/utils/theme.js` (`html.light` toggled alongside `dark` and `data-theme`) and resolved `Mono` / `Ocean` / `Sage` dark-mode frosted glass contrast in `src/styles.css`.
- Fixed Desktop Edition `/billing` 401 forced logout by returning a `200` Desktop Billing overview (`mode: "desktop"`) in `backend/routes/saasRoutes.js` and rendering an offline Ed25519 license activation & plan catalog UI in `src/components/BillingPage.js`.
- Fixed Personal Preferences active card contrast & added synced 5-palette picker (`src/components/PersonalPreferencesPage.js`), fixed English LTR Topbar branch icon overlap (`src/components/BranchSelector.js`), upgraded Toast contrast (`src/context/ToastContext.js`), and expanded Arabic translations (`src/utils/localization.js`).
- Updated release version references across `package.json`, `package-lock.json`, `backend/package-lock.json`, `electron.js`, `README.md`, `SECURITY.md`, and `site/index.html` to `7.5.0`.

---

## [7.4.2] - 2026-12-23

Security hardening, CI/CD supply-chain pinning, backup fail-closed safety, and invoice print/accessibility fixes following v7.4.1.

### Security
- Pinned all GitHub Actions in `.github/workflows/ci.yml` and `.github/workflows/codeql.yml` to immutable full commit SHAs, enforced CycloneDX SBOM generation on release tags, and added a Windows Authenticode signature check warning (`Get-AuthenticodeSignature`).
- Added an explicit dev-script denylist (`backend/debug-login.js`, `backend/reset-admin.js`, `backend/seed.js`, `backend/import-all.js`) inside `scripts/verifyWindowsPackages.js`.
- Enforced server-side base64 MIME allowlisting (`png`, `jpeg`, `jpg`, `webp`) on the `logo` setting in `PUT /api/system/settings` (`backend/routes/systemRoutes.js`).
- Made encrypted backup failures fail-closed in `backend/db.js` when `BACKUP_ENCRYPTION_KEY` is configured by removing the unencrypted `.db` snapshot and throwing.
- Separated the `csrf-csrf` signing secret from `JWT_SECRET` in `backend/server.js` using `CSRF_SECRET` or a derived `HMAC-SHA256` key.
- Cleared one-time bootstrap variables (`ADMIN_PASS`, `RESET_ADMIN_PASSWORD`) from the Electron main process environment after handing them to the backend process (`electron.js`), and logged a non-secret warning when `icacls` fails in `desktop/firstRunSetup.js`.

### Fixed
- Read `settings.printerWidth || settings.printer_width` in `src/components/ThermalInvoice.js` so `58mm` printer settings persist properly, and added explicit `text-white` and `focus-visible:ring-2` styles to dialog action buttons.
- Added `@media print` isolation (`#invoice-print`), logical RTL spacing (`me-2`), and bidi-safe numeric formatting (`dir="ltr"` / `tabular-nums`) to `src/components/InvoiceModal.js`.
- Updated `backend/test/uiVersionSource.test.js` to validate both `printerWidth` and `printer_width`.
- Updated release version references across `package.json`, `package-lock.json`, `backend/package-lock.json`, `electron.js`, `README.md`, `SECURITY.md`, and `site/index.html` to `7.4.2`.

---

## [7.4.1] - 2026-12-22

Minor P2 UI/UX polish release following v7.4.0.

### Changed
- Clarified the `Live Sync` badge in `Sales` and the `Instant Contact` pill in `Customers` with descriptive tooltips.
- Balanced `Save Settings` and `Reset Settings` button sizing in `SettingsPage` and improved `Deactivate / Activate` button contrast in `BranchManagement`.
- Removed the duplicate `Today` badge above the range dropdown in `Reports`.
- Hid single-page pagination controls (`1 / 1`) in `Products` and `Purchases` when only one page is present, and added `disabled:opacity-40` styling on the previous button in `Purchases`.
- Updated release version references across `package.json`, `package-lock.json`, `backend/package-lock.json`, `electron.js`, `README.md`, `SECURITY.md`, and `site/index.html` to `7.4.1`.

---

## [7.4.0] - 2026-12-22

Full-stack UI/UX remediation, accessibility, RTL stability, compact navigation, and handover release following v7.3.0.

### Added
- Redesigned Electron startup splash window (`electron.js`) with a dark gradient layout, SVG logo, smooth progress indicator, bilingual status text, rounded corners, and `ready-to-show` transition to eliminate white flash.
- Added reusable `LegacyRecordsBanner` (`src/components/ui/LegacyRecordsBanner.js`) in `Dashboard` and `Products` for owner-controlled roles to surface unassigned legacy branch records with a direct link to `Branches → Legacy record review`.
- Added a Getting Started checklist on `Dashboard` when the workspace has zero products and zero sales, and added explicit labels across `CommercialDocuments`, `FinanceOps` (Fixed Assets), and `ManufacturingWorkspace` (New BOM).

### Changed
- Merged `Topbar` into a single compact header bar (~60px) with embedded `Ctrl+K` search badge, unified `money` formatting, and a single online/offline indicator; removed duplicate mini KPI cards and static banners (including `"Business Growing"`).
- Converted `MainLayout` to a fixed-viewport shell (`h-screen flex overflow-hidden`) with an independently scrollable `<main>`, grouped the 18 modules in `Sidebar` into `Core`, `Operations`, `Finance`, and `System`, and compacted the footer.
- Defined shared `.app-btn-primary` and `.app-input` styles in `src/styles.css` across all palettes and themes, styling all 18 primary action buttons consistently across `AccountingWorkspace`, `CommercialDocuments`, `FinanceOps`, `ManufacturingWorkspace`, and `WarehouseManagement`.
- Unified Arabic/English copy and RTL/Bidi formatting across `Dashboard`, `PersonalPreferencesPage`, `LoginPage`, `Reports`, `Customers`, `BranchManagement`, `WarehouseManagement`, `AccountingWorkspace`, `SettingsPage`, and `src/utils/localization.js`.

### Fixed
- Fixed desktop RTL disappearance of `Sidebar` by scoping the closed transform strictly to mobile viewports (`max-width: 1023px`).
- Resolved WCAG contrast issues on the `Mono` palette (dark and light) and muted slate labels, unified dark-mode KPI tile surfaces outside `pastel`, and softened `:focus-visible` outlines.
- Fixed clipped action buttons (`Users`, `Suppliers`, `Installments`, `AlertsPanel`), search icon overlap in `ReorderReport`, toast placement (`bottom-end`) and duplicate icons, reconnect-only `"Connected to server"` socket toast, and Title Case assertion in `tests/frontend/main.jsx`.
- Updated release version references across `package.json`, `package-lock.json`, `backend/package-lock.json`, `electron.js`, `README.md`, `SECURITY.md`, and `site/index.html` to `7.4.0`.

---

## [7.3.0] - 2026-12-22

Security hardening, encrypted backup, SBOM, asset optimization, and CI workflow release following v7.2.0.

### Added
- Added AES-256-GCM encrypted backup utility (`backend/utils/encryptedBackup.js`) with salted `crypto.scryptSync` key derivation (`MEBK2` header) and optional secondary backup directory copy (`BACKUP_ENCRYPTION_KEY`, `BACKUP_SECONDARY_DIR`).
- Added `csrf-csrf` (`doubleCsrfProtection`) double-submit CSRF protection with `GET /api/csrf-token` and automatic `x-csrf-token` header handling in `src/api.js`, alongside an Origin/Referer guard for cookie-authenticated unsafe requests.
- Added CycloneDX SBOM generation (`npm sbom --sbom-format=cyclonedx --omit=dev`) and optional Windows Authenticode signing hooks in `.github/workflows/ci.yml`.
- Added Open Graph, Twitter Card, and JSON-LD `SoftwareApplication` metadata to `site/index.html`.

### Security
- Closed all open GitHub Code Scanning alerts (`#104`, `#106`, and dismissed `#107` as false positive after implementing `csrf-csrf` double-submit protection).
- Redacted generated initial admin password from stdout logs, hardened JWT secret Windows ACL via `icacls`, masked `license_key` in `GET`/`PUT /settings`, mounted `auth` and rate limiting on `/uploads`, lowered global body limit to `4mb`, reduced default `JWT_EXPIRES` to `24h`, removed `'unsafe-inline'` from CSP `scriptSrc`, changed `GET /backup` to `POST /backup`, stopped trimming passwords, and moved account-disabled check after `bcrypt.compare`.
- Hardened `.github/workflows/ci.yml`: scoped `WIN_CSC_LINK`/`WIN_CSC_KEY_PASSWORD` secrets to push events, enforced tag upload failure safety, added job `timeout-minutes` and backend `node --check` checks, and switched the blocking audit gate to production dependencies (`--omit=dev`) while keeping the full audit JSON artifact.

### Changed
- Optimized branding PNG and ICO assets (`public/`, `src/`, `site/`), reducing total asset size by 92.9% (7.57 MB to 553 KB).
- Extracted constants and helper modules from `BranchManagement`, `AccountingWorkspace`, `Dashboard`, `Installments`, and `Users`, and batched `MutationObserver` translations per `requestAnimationFrame` in `src/App.js`.
- Migrated `src/socket.js` from `process.env.*` to Vite `import.meta.env.*` and made Electron GPU disable opt-in (`ELECTRON_DISABLE_GPU=1`).
- Updated release version references across `package.json`, `package-lock.json`, `backend/package-lock.json`, `README.md`, `SECURITY.md`, and `site/index.html` to `7.3.0`.

---

## [7.2.0] - 2026-12-21

Documentation, UI polish, and release-pipeline hardening release following v7.1.0.

### Changed
- Updated release version references across `package.json`, `package-lock.json`, `README.md`, `SECURITY.md`, and `site/index.html` to `7.2.0`.
- Added `overwrite_files: false` to `Publish GitHub Release assets` in `.github/workflows/ci.yml` so manual immutable releases do not cause tag workflow collisions.
- Verified full backend test suite, frontend build, Electron runtime syntax checks, and universal Corbel CSS harmonization (`bg-slate-950` scoped strictly to full-page shells; inner fields/cards/tooltips styled as frosted glass).

---

## [7.1.0] - 2026-12-21

UI/UX redesign and security-remediation release.

### Added
- Applied Corbel pastel frosted-glass UI/UX redesign across the desktop application and GitHub Pages landing site (`site/index.html`), setting `pastel` as the default palette with full light/dark and 4-palette consistency.

### Security
- Resolved all 98 open GitHub Code Scanning alerts: added raster logo URL sanitization with `lodash.escape` (`src/utils/branding.js`), restricted logo uploads in `SettingsPage.js`, and mounted shared `express-rate-limit` middleware (`backend/middleware/rateLimit.js`) across all 20 API route modules and `/uploads`.

---

## [7.0.0] - 2026-12-21

Major ERP release bringing the expanded accounting, treasury, warehouse, commercial document, financial operations, and manufacturing modules together with dedicated UI workspaces.

### Added
- Double-entry General Ledger, Trial Balance, Income Statement, and Balance Sheet workflows (Phase 5).
- Cashboxes, banks, transfers, and GL-linked treasury movements (Phase 6).
- Multi-warehouse inventory, units of measurement, and accounting report views (Phases 7 & 12).
- Commercial documents, customer/supplier subledgers, fixed assets, checks, expenses, and manufacturing BOM/production orders (Phases 8–11).
- Dedicated UI workspaces for accounting, treasury, documents, warehouses, finance ops, and manufacturing.
- Proprietary `LICENSE` file and GitHub Pages landing site (`site/`) with automated deployment workflow (`.github/workflows/pages.yml`).

### Maintenance
- Updated `README.md` and `SECURITY.md` for the expanded ERP scope and `7.0.0` release baseline.
- Cleaned up legacy branch filters in `.github/workflows/ci.yml` and `.github/workflows/codeql.yml`, and added `desktop/backendHealth.js` and `desktop/firstRunSetup.js` to CI syntax checks.

---

## [6.0.1] - 2026-12-03

Patch release containing the latest maintenance and Windows desktop fixes merged after v6.0.0.

### Fixes
- Read the sidebar and splash-screen version labels from the shared application version in the root package metadata, preventing stale hard-coded version numbers.
- Adjust thermal invoice print CSS to let the Windows printer driver select a supported page size rather than forcing a custom `@page` size that some drivers reject.
- Keep the thermal invoice print surface visible and unclipped while suppressing the preview dialog controls.

### Security and maintenance
- Upgrade GitHub Actions and CodeQL actions to current Node.js 24-compatible action releases.
- Preserve CodeQL SARIF output as a workflow artifact when repository Code Scanning upload is unavailable.
- Add weekly Dependabot npm update coverage for the backend package directory.

### Validation
- Backend tests, frontend build, dependency audits, Electron interaction tests, Windows installer/portable packaging, package-content verification, and CodeQL analysis passed in the corresponding pull request workflows.
- Actual physical-printer compatibility remains subject to a manual check with the target Windows printer and its driver.

---

## [6.0.0] - 2026-12-02

Major product release consolidating the engineering work merged into `main` across Phases 1–16 and the subsequent owner/preferences improvements.

### Security, access, and account management
- Strengthened authentication, role-based authorization, route protection, and branch-scoped data access.
- Added protections for owner and primary-administrator accounts, strict account-state validation, safer password-reset flows, and account reactivation.
- Separated personal language/theme preferences from owner-only company and system settings; preferences are stored per signed-in account.
- Added initial-owner bootstrap safeguards without changing the existing primary administrator credentials.

### Business workflows and data integrity
- Hardened transactional sales, purchasing, product, customer, supplier, and installment operations.
- Added installment payment history with transactional balance updates and branch-scoped access.
- Prevented deletion of installment contracts with recorded payments or inconsistent balances.
- Added legacy branch-assignment preview/preflight safeguards; actual legacy mapping remains an owner-controlled operation.

### Operations, reporting, and usability
- Added branch-aware operational health, reporting, alerts, saved-search, and selected-export improvements.
- Improved accessibility, navigation, validation, and role-aware UI behavior.
- Documented the current architecture, frontend/UI inventory, security boundaries, feature inventory, and release gates.

### Windows desktop
- Retained the React, Express, SQLite, and Electron desktop architecture.
- Hardened first-run setup, backend lifecycle, backup safeguards, and Windows package verification.
- Builds include the Windows installer and portable executable, with a SHA-256 release manifest.

### Validation and known release gates
- The 2026-12-02 mainline CI run verified backend tests, frontend build, Electron interaction tests, Windows installer/portable packaging, package contents, and SHA-256 manifest generation.
- Manual acceptance remains necessary for a real Windows install/upgrade, printer and file-dialog behavior, screen-reader/RTL/LTR workflows, and owner-approved legacy branch mapping on a disposable database copy.
- Windows packages are not code-signed unless a signing certificate is configured.
