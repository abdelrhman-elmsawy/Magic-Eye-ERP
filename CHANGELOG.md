# Changelog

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
