"use strict";

/**
 * Legacy MySQL import script — intentionally retired.
 *
 * Magic Eye ERP runs natively on SQLite (Desktop & Database-per-Tenant SaaS).
 * Use the supported REST API or owner-verified backup/restore endpoints instead.
 */
console.error(
  "Legacy MySQL import-all.js has been retired. Use the supported Magic Eye ERP API or verified backup/restore workflow."
);
process.exitCode = 1;
