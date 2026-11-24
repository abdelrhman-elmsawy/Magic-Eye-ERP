require("dotenv").config();

const bcrypt =
  require("bcryptjs");

const database =
  require("./db");

/* ==================================
   DB
================================== */

const db =
  database.raw ||
  database.db ||
  database;

/* ==================================
   CONFIG
================================== */

const ROUNDS =
  Number(
    process.env
      .BCRYPT_ROUNDS
  ) || 10;

const RESET =
  process.argv.includes(
    "--reset"
  );

/* ==================================
   HELPERS
================================== */

function now() {
  return new Date()
    .toISOString();
}

function log(...msg) {
  console.log(...msg);
}

function clean(v) {
  return String(v || "")
    .trim()
    .toLowerCase();
}

/* ==================================
   MAIN
================================== */

async function seed() {
  try {
    const users = [
      {
        username:
          clean(
            process.env
              .ADMIN_USER ||
              "admin"
          ),
        password:
          process.env
            .ADMIN_PASS ||
          "ChangeThisAdmin123!",
        role: "admin"
      },

      {
        username:
          clean(
            process.env
              .STAFF_USER ||
              "staff"
          ),
        password:
          process.env
            .STAFF_PASS ||
          "ChangeThisStaff123!",
        role: "staff"
      }
    ];

    // Hash passwords before opening the synchronous SQLite transaction.
    const preparedUsers = await Promise.all(
      users.map(async (item) => ({
        ...item,
        hash: await bcrypt.hash(item.password, ROUNDS)
      }))
    );

    const trx =
      db.transaction(() => {
        if (RESET) {
          db.prepare(`
            DELETE FROM users
            WHERE role IN ('admin','staff')
          `).run();

          log(
            "🧹 Existing seed users removed"
          );
        }

        for (const item of preparedUsers) {
          const exists =
            db.prepare(`
              SELECT id
              FROM users
              WHERE LOWER(username)=LOWER(?)
              LIMIT 1
            `).get(
              item.username
            );

          if (exists) {
            log(
              `⚠️ ${item.username} already exists`
            );
            continue;
          }

          db.prepare(`
            INSERT INTO users
            (
              username,
              password,
              role,
              is_active,
              branch_id,
              last_seen
            )
            VALUES (?,?,?,?,?,?)
          `).run(
            item.username,
            item.hash,
            item.role,
            1,
            1,
            now()
          );

          log(
            `✅ Created ${item.role}: ${item.username}`
          );
        }
      });

    trx();

    log(
      "\n🔥 Seed completed successfully"
    );
  } catch (err) {
    console.error(
      "❌ Seed Error:",
      err.message
    );

    process.exit(1);
  }
}

seed();