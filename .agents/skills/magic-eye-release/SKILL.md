---
name: magic-eye-release
description: Use when preparing or verifying Magic Eye ERP commits, Windows installer/portable artifacts, version changes, or release readiness.
---

# Magic Eye release workflow

## Before release work

1. Confirm the repository root, `main`, `origin`, clean/dirty state, and latest remote revision. Fetch `origin/main` before the implementation session.
2. Preserve unrelated user changes. Never create a branch, PR, force push, or publish an artifact unless the user explicitly requested publication.
3. Check package version, Node engine, lockfiles, migrations, release scripts, and signing configuration.

## Verification

1. Run `npm test`, `npm run test:frontend`, and `npm run build`.
2. For Windows release changes, run `npm run dist` and `npm run verify:windows-packages`.
3. Confirm the verifier's required archive entries and that data, secrets, and excluded runtime directories are absent.
4. State whether the binaries are signed. Do not equate successful packaging with interactive install/upgrade acceptance.
5. Review the full staged diff, commit a verified unit directly to `main`, push without force, and confirm local and remote SHAs.

## Guardrails

- Do not publish a release from a development verification build.
- Do not include production databases, backups, logs, uploads, credentials, signing keys, or private business data.
- Keep a failed or incomplete package out of any release channel; document the precise blocker and retain safe independent work.

## Completion evidence

Report commit and remote SHA, tests, artifact names and hashes when available, signing status, verifier result, and manual acceptance still required.
