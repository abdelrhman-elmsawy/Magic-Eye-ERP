"use strict";

function tableExists(db, table) {
  return Boolean(db.prepare(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?"
  ).get(table));
}

function columnExists(db, table, column) {
  if (!tableExists(db, table)) return false;
  return db.prepare("PRAGMA table_info(" + table + ")").all()
    .some((item) => item.name === column);
}

/** Adds an optional business-activity registry and leaves existing branches unmapped. */
function migrateBusinessActivities(db) {
  const run = db.transaction(() => {
    db.exec(
      "CREATE TABLE IF NOT EXISTS business_activities (" +
      "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
      "code TEXT NOT NULL COLLATE NOCASE UNIQUE, " +
      "name TEXT NOT NULL, " +
      "is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)), " +
      "created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, " +
      "updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" +
      ")"
    );

    if (tableExists(db, "branches") && !columnExists(db, "branches", "activity_id")) {
      db.exec(
        "ALTER TABLE branches ADD COLUMN activity_id INTEGER " +
        "REFERENCES business_activities(id) ON DELETE RESTRICT"
      );
    }

    if (tableExists(db, "branches") && columnExists(db, "branches", "activity_id")) {
      db.exec(
        "CREATE INDEX IF NOT EXISTS idx_branches_activity_id " +
        "ON branches(activity_id)"
      );
      db.exec(
        "CREATE TRIGGER IF NOT EXISTS trg_branches_active_activity_insert " +
        "BEFORE INSERT ON branches " +
        "WHEN NEW.activity_id IS NOT NULL AND NOT EXISTS (" +
          "SELECT 1 FROM business_activities WHERE id=NEW.activity_id AND is_active=1" +
        ") BEGIN SELECT RAISE(ABORT, 'Unknown or inactive business activity'); END"
      );
      db.exec(
        "CREATE TRIGGER IF NOT EXISTS trg_branches_active_activity_update " +
        "BEFORE UPDATE OF activity_id ON branches " +
        "WHEN NEW.activity_id IS NOT NULL AND NEW.activity_id IS NOT OLD.activity_id " +
        "AND NOT EXISTS (SELECT 1 FROM business_activities " +
          "WHERE id=NEW.activity_id AND is_active=1) " +
        "BEGIN SELECT RAISE(ABORT, 'Unknown or inactive business activity'); END"
      );
      db.exec(
        "CREATE TRIGGER IF NOT EXISTS trg_business_activities_in_use " +
        "BEFORE UPDATE OF is_active ON business_activities " +
        "WHEN NEW.is_active=0 AND OLD.is_active=1 AND EXISTS (" +
          "SELECT 1 FROM branches WHERE activity_id=OLD.id" +
        ") BEGIN SELECT RAISE(ABORT, 'Business activity is assigned to a branch'); END"
      );
    }

    db.exec(
      "CREATE TABLE IF NOT EXISTS app_migrations (" +
      "name TEXT PRIMARY KEY, " +
      "applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" +
      ")"
    );
    const migrationName = "business_activities_v1";
    const alreadyApplied = Boolean(
      db.prepare("SELECT 1 FROM app_migrations WHERE name=?").get(migrationName)
    );
    if (!alreadyApplied) {
      db.prepare("INSERT INTO app_migrations (name) VALUES (?)").run(migrationName);
    }
    return { alreadyApplied };
  });

  return run.immediate();
}

module.exports = { migrateBusinessActivities };
