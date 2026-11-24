const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Database = require("better-sqlite3");

test("SQLite online backup preserves committed data with WAL enabled", async () => {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), "magic-eye-backup-test-")
  );

  const sourcePath = path.join(directory, "source.db");
  const backupPath = path.join(directory, "backup.db");
  const source = new Database(sourcePath);

  try {
    source.pragma("journal_mode = WAL");
    source.exec("CREATE TABLE records (id INTEGER PRIMARY KEY, value TEXT NOT NULL)");
    source.prepare("INSERT INTO records (value) VALUES (?)").run("committed-before-backup");

    await source.backup(backupPath);

    const backup = new Database(backupPath);
    try {
      const row = backup.prepare("SELECT value FROM records WHERE id = 1").get();
      assert.equal(row.value, "committed-before-backup");
      assert.deepEqual(backup.pragma("integrity_check"), [{ integrity_check: "ok" }]);
    } finally {
      backup.close();
    }
  } finally {
    source.close();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
