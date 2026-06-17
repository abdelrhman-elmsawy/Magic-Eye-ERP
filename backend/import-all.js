require("dotenv").config();

const mysql =
  require("mysql2/promise");

const sqlite =
  require("./db");

/* ==================================
   SQLITE
================================== */

const db =
  sqlite.raw ||
  sqlite.db ||
  sqlite;

/* ==================================
   CONFIG
================================== */

const TABLES = [
  "users",
  "customers",
  "suppliers",
  "products",
  "purchases",
  "sales",
  "installments"
];

const RESET =
  process.argv.includes(
    "--reset"
  );

/* ==================================
   HELPERS
================================== */

function log(...msg) {
  console.log(...msg);
}

function placeholders(n) {
  return Array(n)
    .fill("?")
    .join(",");
}

/* ==================================
   MAIN
================================== */

async function run() {
  let conn;

  try {
    conn =
      await mysql.createConnection({
        host:
          process.env
            .MYSQL_HOST ||
          "localhost",

        user:
          process.env
            .MYSQL_USER ||
          "root",

        password:
          process.env
            .MYSQL_PASS ||
          "",

        database:
          process.env
            .MYSQL_DB ||
          "magic_eye_import"
      });

    log(
      "🔥 MySQL Connected"
    );

    if (
      typeof sqlite.backup ===
      "function"
    ) {
      sqlite.backup();

      log(
        "💾 SQLite Backup Created"
      );
    }

    for (const table of TABLES) {
      log(
        `\n📦 Importing ${table}...`
      );

      const [rows] =
        await conn.query(
          `SELECT * FROM ${table}`
        );

      if (!rows.length) {
        log(
          "⚠️ Empty table"
        );
        continue;
      }

      const pragma =
        db.prepare(
          `PRAGMA table_info(${table})`
        ).all();

      const allowed =
        pragma.map(
          (x) =>
            x.name
        );

      if (RESET) {
        db.prepare(
          `DELETE FROM ${table}`
        ).run();

        log(
          "🧹 Old data cleared"
        );
      }

      let inserted = 0;
      let skipped = 0;

      const trx =
        db.transaction(
          () => {
            for (const row of rows) {
              try {
                const cols =
                  Object.keys(
                    row
                  ).filter(
                    (
                      key
                    ) =>
                      allowed.includes(
                        key
                      )
                  );

                if (
                  !cols.length
                ) {
                  skipped++;
                  continue;
                }

                const vals =
                  cols.map(
                    (
                      c
                    ) =>
                      row[
                        c
                      ]
                  );

                const stmt =
                  db.prepare(
                    `
                    INSERT OR IGNORE INTO ${table}
                    (${cols.join(",")})
                    VALUES (${placeholders(cols.length)})
                    `
                  );

                const info =
                  stmt.run(
                    ...vals
                  );

                if (
                  info.changes >
                  0
                ) {
                  inserted++;
                } else {
                  skipped++;
                }
              } catch {
                skipped++;
              }
            }
          }
        );

      trx();

      log(
        `✅ Imported: ${inserted}`
      );

      log(
        `⚠️ Skipped: ${skipped}`
      );
    }

    await conn.end();

    log(
      "\n🔥 Migration Completed Successfully"
    );
  } catch (err) {
    console.error(
      "❌ Migration Error:",
      err.message
    );

    if (conn) {
      try {
        await conn.end();
      } catch {}
    }

    process.exit(1);
  }
}

run();