const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Database = require("better-sqlite3");
const { migrateCustomerIdentity, createPreMigrationBackup } = require("../migrations/customerIdentity");

function fixture() {
  const db = new Database(":memory:");
  db.exec(`
    CREATE TABLE customers (
      id INTEGER PRIMARY KEY,
      name TEXT,
      phone TEXT
    );
    CREATE TABLE sales (
      id INTEGER PRIMARY KEY,
      customer_name TEXT,
      total REAL
    );
    CREATE TABLE installments (
      id INTEGER PRIMARY KEY,
      customer_name TEXT,
      phone TEXT,
      total REAL
    );
    INSERT INTO customers (id, name, phone) VALUES
      (1, 'Alice', '111111'),
      (2, 'Sam', '222222'),
      (3, 'SAM', '333333');
    INSERT INTO sales (id, customer_name, total) VALUES
      (1, ' alice ', 100),
      (2, 'Sam', 200),
      (3, 'Cash', 50);
    INSERT INTO installments (id, customer_name, phone, total) VALUES
      (1, 'ALICE', '111111', 100),
      (2, 'Sam', '333333', 200),
      (3, 'Sam', '999999', 300),
      (4, 'Sam', '', 400);
  `);
  return db;
}

test("customer history migration links only unambiguous identities", () => {
  const db = fixture();
  try {
    const first = migrateCustomerIdentity(db);
    assert.deepEqual(first, { salesLinked: 1, installmentsLinked: 2, alreadyApplied: false });

    assert.equal(db.prepare("SELECT customer_id FROM sales WHERE id=1").get().customer_id, 1);
    assert.equal(db.prepare("SELECT customer_id FROM sales WHERE id=2").get().customer_id, null);
    assert.equal(db.prepare("SELECT customer_id FROM sales WHERE id=3").get().customer_id, null);

    assert.equal(db.prepare("SELECT customer_id FROM installments WHERE id=1").get().customer_id, 1);
    assert.equal(db.prepare("SELECT customer_id FROM installments WHERE id=2").get().customer_id, 3);
    assert.equal(db.prepare("SELECT customer_id FROM installments WHERE id=3").get().customer_id, null);
    assert.equal(db.prepare("SELECT customer_id FROM installments WHERE id=4").get().customer_id, null);

    assert.deepEqual(db.pragma("integrity_check"), [{ integrity_check: "ok" }]);

    assert.throws(
      () => db.prepare("INSERT INTO sales (customer_name, customer_id, total) VALUES ('Invalid', 999, 10)").run(),
      /Invalid sales customer_id/
    );
    assert.throws(
      () => db.prepare("DELETE FROM customers WHERE id=1").run(),
      /Customer has financial history/
    );
    assert.throws(
      () => db.prepare("DELETE FROM customers WHERE id=2").run(),
      /Customer has financial history/
    );

    db.prepare("INSERT INTO customers (id, name, phone) VALUES (4, 'Late Customer', '444444')").run();
    db.prepare("INSERT INTO sales (id, customer_name, total) VALUES (4, 'Late Customer', 75)").run();

    assert.deepEqual(migrateCustomerIdentity(db), {
      salesLinked: 0,
      installmentsLinked: 0,
      alreadyApplied: true
    });
    assert.equal(
      db.prepare("SELECT customer_id FROM sales WHERE id=4").get().customer_id,
      null
    );
  } finally {
    db.close();
  }
});

test("customer history migration safely adds columns to an existing legacy schema", () => {
  const db = new Database(":memory:");
  try {
    db.exec(`
      CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, phone TEXT);
      CREATE TABLE sales (id INTEGER PRIMARY KEY, customer_name TEXT);
      CREATE TABLE installments (id INTEGER PRIMARY KEY, customer_name TEXT, phone TEXT);
    `);
    migrateCustomerIdentity(db);
    const salesColumns = db.prepare("PRAGMA table_info(sales)").all().map((column) => column.name);
    const installmentColumns = db.prepare("PRAGMA table_info(installments)").all().map((column) => column.name);
    assert.ok(salesColumns.includes("customer_id"));
    assert.ok(installmentColumns.includes("customer_id"));
    assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_sales_customer_id'").get());
    assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_installments_customer_id'").get());
  } finally {
    db.close();
  }
});

test("pre-migration VACUUM backup preserves a consistent WAL database snapshot", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-customer-backup-"));
  const sourcePath = path.join(directory, "live.db");
  const backupPath = path.join(directory, "before-migration.db");
  const source = new Database(sourcePath);
  try {
    source.pragma("journal_mode = WAL");
    source.exec("CREATE TABLE records (id INTEGER PRIMARY KEY, value TEXT NOT NULL)");
    source.prepare("INSERT INTO records (value) VALUES (?)").run("preserve-this-row");
    createPreMigrationBackup(source, backupPath);

    const snapshot = new Database(backupPath, { readonly: true });
    try {
      assert.equal(
        snapshot.prepare("SELECT value FROM records WHERE id=1").get().value,
        "preserve-this-row"
      );
      assert.deepEqual(snapshot.pragma("integrity_check"), [{ integrity_check: "ok" }]);
    } finally {
      snapshot.close();
    }
    assert.equal(source.prepare("SELECT COUNT(*) AS count FROM records").get().count, 1);
  } finally {
    source.close();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

