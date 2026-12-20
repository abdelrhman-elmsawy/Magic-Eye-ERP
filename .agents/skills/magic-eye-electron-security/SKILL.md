---
name: magic-eye-electron-security
description: Use when changing Electron main/preload code, IPC, renderer privileges, navigation, file access, native modules, or desktop packaging in Magic Eye ERP.
---

# Magic Eye Electron security workflow

## Read first

- `AGENTS.md`
- `electron.js`, `preload.js`, and the affected modules in `desktop/`
- Electron security configuration and the `build` section of `package.json`
- `scripts/verifyWindowsPackages.js`

## Workflow

1. Trace the renderer request through the narrow preload API, IPC validation, main process, and backend capability.
2. Keep context isolation, sandboxing, disabled renderer Node integration, restrictive navigation, and explicit IPC allowlists.
3. Validate sender, arguments, paths, ownership, and user intent in the privileged process. Do not expose unrestricted filesystem, shell, or database access.
4. Check external navigation, window creation, protocol handlers, update behavior, native module rebuilds, and packaged file inclusion/exclusion.
5. Run the relevant tests and `npm run dist`; then run `npm run verify:windows-packages` and inspect the archive manifest.

## Guardrails

- Do not place databases, backups, logs, uploads, `.env` files, signing material, or customer data in an artifact.
- Do not add a new IPC channel when an existing narrow capability can be extended safely.
- Report signing and interactive install limitations accurately; a build is not proof of safe runtime behavior.

## Completion evidence

Record the privilege path reviewed, package targets built, archive checks, and any manual Windows acceptance still outstanding.
