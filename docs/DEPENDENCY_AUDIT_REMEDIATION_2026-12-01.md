# Dependency audit remediation — 2026-12-01

## Finding

The post-merge CI run for Phase 12 commit `95637fd95ebb339efbe04684b6f7ef935fb55b24` failed the root dependency audit. The root lockfile selected Terser 5.46.1, which is affected by GHSA-6jpm-p5cq-9q44 (input source-map `sourcesContent` leakage). The advisory's fixed release is 5.51.3; the repository pins the current 5.51.4 release line through an npm override.

- Advisory: https://github.com/terser/terser/security/advisories/GHSA-6jpm-p5cq-9q44
- Fixed release notes: https://github.com/terser/terser/blob/master/CHANGELOG.md

## Remediation

- Add a root npm override for `terser` at `^5.51.4`, so transitive consumers cannot resolve the vulnerable 5.46.1 copy.
- Update the root lockfile's resolved Terser package version to 5.51.4.
- Leave backend dependencies and application runtime behavior unchanged.

## Verification required

The remediation is complete only when the PR's CI confirms all of the following on the same head:

1. `npm ci` succeeds using the committed lockfile.
2. Backend tests and frontend production build pass.
3. Root and backend `npm audit --audit-level=low` both report zero vulnerabilities.
4. Electron interaction tests pass.
5. Windows installer and portable packaging both complete.

## GitHub Actions artifact quota

The failed post-merge run also reported that GitHub Actions artifact storage was at quota while uploading optional audit-report artifacts. The workflow already marks these uploads `continue-on-error`; this is a storage/retention issue, not a code or build failure. The Windows package job was skipped because it depends on the failed audit job, not because the artifact upload failed. Once the audit gate passes, Windows packaging should run again. Downloadable artifacts may remain unavailable until GitHub recalculates storage usage or old artifacts are removed.
