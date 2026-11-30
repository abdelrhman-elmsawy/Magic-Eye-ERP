# Desktop hardening — Phase 6

## Scope

This phase hardens the Electron desktop boundary without changing ERP business data or database ownership.

## Packaged application protocol

- The packaged renderer is served from the registered `magic-eye://erp` origin.
- Asset paths are decoded once and reject malformed encoding, NUL bytes, dot segments, encoded/backslash traversal, drive-like segments, and unexpected protocol/host values.
- The final resolved path must remain inside the packaged `build` directory.
- Missing or unreadable assets return controlled error responses and are logged rather than crashing the Electron main process.

## External navigation

Only the exact HTTPS portfolio host `abdelrhman-elmsawy.github.io` is permitted through the external browser handler. Other origins, protocols, credentials, and non-default ports are denied.

## Preload boundary

The current preload exposes only frozen, read-only runtime metadata and the dynamically selected loopback API base URL. It does not expose Node APIs, arbitrary IPC, filesystem access, or generic shell methods.

## Verification

The resolver and external-host policy are covered by Node's built-in test runner. These unit tests complement, but do not replace, a packaged Windows smoke test on a clean machine. The latter remains a release gate.

## Remaining Phase 6 work

- Measure cold start and renderer responsiveness on representative Windows hardware.
- Exercise backend startup failure, unexpected exit, bounded restart attempts (1s/2s/5s), health-confirmed retry-budget reset, and graceful/forced shutdown (5s grace plus bounded final wait).
- Verify native file dialogs, printing, exports, backup destinations, and update-over-existing-install behavior on Windows.
- Confirm packaged protocol behavior from actual NSIS and portable builds.
