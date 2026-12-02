# Phase 14 — Desktop release readiness and recovery confidence

**Status: Merged through PR #35. Same-head Linux/Windows CI and CodeQL passed on commit `ea5c71e`; Windows package verification wrote the SHA-256 manifest. GitHub's optional artifact upload was unavailable because repository artifact storage quota was full. Owner-controlled Windows manual acceptance remains open.**

## Goal

Turn the desktop release gates carried forward from Phases 9, 11, 12, and 13 into a repeatable acceptance process. Strengthen automated evidence for Windows packaging and SQLite backup paths, while keeping physical-device and owner-controlled installation checks explicit.

A successful CI build is not equivalent to an installed, upgraded, printed, or restored real Windows shop. Use a disposable Windows profile and synthetic database for all destructive checks.

## Scope

### 1. Windows package integrity

- Verify that both configured deliverables exist after the Windows build: Magic-Eye-ERP-Setup.exe and Magic-Eye-ERP-Portable.exe.
- Inspect the packaged app.asar inventory and reject developer/local state: .env, SQLite databases/seeds, backup/log/upload directories, runtime secrets, and build caches.
- Require the packaged Electron entry point, backend, migrations/utilities, renderer build, role policy, and first-run helper to be present.
- Write a release manifest with build commit, package names, byte sizes, and SHA-256 digests. Attempt an optional artifact upload; if repository storage quota prevents retention, preserve the successful build/verification result and report the artifact limitation explicitly.
- Keep package verification in the same Windows CI job and on the same PR head as tests and CodeQL.

### 2. Windows filesystem and backup recovery

- Exercise application backup creation when the absolute SQLite path contains spaces and non-ASCII characters, while APP_DATA_DIR intentionally points elsewhere.
- Assert that backup output stays in the canonical directory beside the selected database, can be opened, passes PRAGMA integrity_check, and preserves a committed marker record.
- Keep restore verification on a separate disposable copy. Never restore over the running database or inspect customer data in CI.
- Record that successful CI write/read checks do not prove the ACLs of a real user's Windows profile; actual destination-permission review remains manual.

### 3. Packaged Windows acceptance runbook

Record and execute, on a disposable Windows test profile:

- Fresh install: first-run administrator credentials appear once, can be saved before dismissal, and are not written to logs.
- Restart: the same database and JWT secret remain in use; the first-run credentials dialog does not reappear.
- Upgrade: an existing database, users, settings, and business records are preserved.
- Backup/recovery: the expected backup directory is writable, a backup opens with SQLite integrity intact, and recovery is rehearsed only against a copy.
- File selection: the Settings logo image picker accepts a valid image, rejects non-images and files over 2 MiB, and handles cancel/no-selection safely.
- Printing: standard and thermal invoice previews use the expected paper width, clipping, margins, Arabic/English text, and actual printer output.
- Accessibility/display: keyboard-only navigation, focus, contrast, Windows scaling, and screen-reader spot checks across the main operational screens.
- Locale/direction: Arabic RTL and English LTR for long labels, tables, reports, dialogs, charts, settings, and printer previews.
- Cross-cutting: branch/user switching, role visibility, stock and financial records remain unchanged during search/export/print.

### 4. Evidence and release controls

- Store the test build/version, Windows edition/build, display scale, locale, printer model/paper width, test role/branch, result, and evidence reference in the acceptance log.
- Keep failed or untested manual items open; do not infer a pass from screenshots of unrelated screens or from CI alone.
- No production rollout, data migration, restore-overwrite operation, or public/private upload policy change is included.

## Automated work started in this phase

- scripts/verifyWindowsPackages.js validates the Windows installer and portable executable, inventories app.asar, checks required and forbidden package content, and writes a SHA-256 release manifest.
- desktopBackupPaths.test.js exercises the real application backup helper using an absolute SQLite path with spaces and Arabic characters and an independent APP_DATA_DIR.
- The Windows CI job runs package verification immediately after both Windows package targets build and includes the manifest in the optional artifact upload.

## Acceptance criteria

- [x] Phase 13 is merged to main; same-head CI and CodeQL passed before Phase 14 started.
- [x] Windows package verifier passes after both installer and portable builds on the same final Phase 14 head (PR #35; commit ea5c71e).
- [x] Backup-path regression passes on Linux and Windows with spaces/non-ASCII path segments and a separate APP_DATA_DIR.
- [x] Backend tests (264/264), Electron interaction tests, frontend build, root/backend dependency audits (zero known vulnerabilities), CodeQL, Windows package builds, and package-content verification pass on one final Phase 14 PR head (PR #35; commit ea5c71e).
- [ ] Manual fresh-install, restart, upgrade, file-picker, printer, keyboard/screen-reader, scaling, and Arabic/English checks are recorded on a disposable Windows installation.
- [ ] Backup destination permissions and recovery are recorded on a real supported Windows profile using synthetic data only.
- [ ] Phase 9 saved-search/export/report checklist is updated with actual results; no manual item is marked complete without execution.
- [ ] No secrets, live databases, backups, generated installers, or user data are committed.

## Explicit non-goals

- No automatic restore over an active database.
- No migration or reassignment of legacy branch/customer records.
- No assumption that the /uploads directory is empty or private on existing installations.
- No change to printer paper-size policy without testing the actual supported printer configurations.
- No WCAG conformance claim without a complete audit and assistive-technology verification.
- No production release without explicit owner approval.
