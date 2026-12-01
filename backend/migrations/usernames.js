"use strict";

function tableExists(db, table) {
  return Boolean(
    db.prepare(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?"
    ).get(table)
  );
}

function columnExists(db, table, column) {
  return db.prepare("PRAGMA table_info(" + table + ")").all()
    .some((item) => item.name === column);
}

function countLegacyCaseInsensitiveConflicts(db) {
  return db.prepare(`
    SELECT COUNT(*) AS total
    FROM (
      SELECT LOWER(username) AS normalized_username
      FROM users
      WHERE username IS NOT NULL
      GROUP BY LOWER(username)
      HAVING COUNT(*) > 1
    )
  `).get().total;
}

/**
 * Make username identity case-insensitive without rewriting or deleting
 * existing accounts. Legacy collisions are preserved for explicit review;
 * database triggers prevent any new collisions from being introduced.
 */
function migrateUsernames(db) {
  if (!tableExists(db, "users") || !columnExists(db, "users", "username")) {
    return {
      alreadyApplied: false,
      legacyConflictGroups: 0
    };
  }

  const run = db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS app_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_users_username_lower
      ON users(LOWER(username));

      CREATE TRIGGER IF NOT EXISTS trg_users_username_ci_insert
      BEFORE INSERT ON users
      WHEN NEW.username IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM users
          WHERE LOWER(username) = LOWER(NEW.username)
        )
      BEGIN
        SELECT RAISE(ABORT, 'Username already exists (case-insensitive)');
      END;

      CREATE TRIGGER IF NOT EXISTS trg_users_username_ci_update
      BEFORE UPDATE OF username ON users
      WHEN NEW.username IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM users
          WHERE id <> OLD.id
            AND LOWER(username) = LOWER(NEW.username)
        )
      BEGIN
        SELECT RAISE(ABORT, 'Username already exists (case-insensitive)');
      END;
    `);

    const migrationName = "username_case_insensitive_v1";
    const alreadyApplied = Boolean(
      db.prepare("SELECT 1 FROM app_migrations WHERE name=?").get(migrationName)
    );

    if (!alreadyApplied) {
      db.prepare("INSERT INTO app_migrations (name) VALUES (?)").run(migrationName);
    }

    return {
      alreadyApplied,
      legacyConflictGroups: countLegacyCaseInsensitiveConflicts(db)
    };
  });

  return run.immediate();
}

module.exports = {
  migrateUsernames
};
