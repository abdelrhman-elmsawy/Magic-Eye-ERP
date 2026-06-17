require("dotenv").config();

const mysql =
  require("mysql2/promise");

const bcrypt =
  require("bcryptjs");

/* ==================================
   CONFIG
================================== */

const SALT_ROUNDS =
  Number(
    process.env
      .BCRYPT_ROUNDS
  ) || 10;

const DRY_RUN =
  process.argv.includes(
    "--dry-run"
  );

/* ==================================
   HELPERS
================================== */

function isHashed(v) {
  const pass =
    String(v || "").trim();

  return (
    pass.startsWith(
      "$2a$"
    ) ||
    pass.startsWith(
      "$2b$"
    ) ||
    pass.startsWith(
      "$2y$"
    )
  );
}

function clean(v) {
  return String(v || "")
    .trim();
}

/* ==================================
   MAIN
================================== */

async function run() {
  let db;

  try {
    db =
      await mysql.createConnection({
        host:
          process.env.DB_HOST,
        user:
          process.env.DB_USER,
        password:
          process.env.DB_PASS,
        database:
          process.env.DB_NAME
      });

    console.log(
      "Connected To Database 🔥"
    );

    if (DRY_RUN) {
      console.log(
        "Running in DRY-RUN mode (no updates)"
      );
    }

    const [users] =
      await db.query(`
        SELECT
          id,
          username,
          password
        FROM users
      `);

    if (!users.length) {
      console.log(
        "No users found."
      );

      await db.end();
      return;
    }

    let converted = 0;
    let skipped = 0;
    let failed = 0;

    await db.beginTransaction();

    for (const user of users) {
      try {
        const username =
          clean(
            user.username
          ) || "Unknown";

        const pass =
          clean(
            user.password
          );

        if (!pass) {
          console.log(
            `Skipped Empty Password: ${username}`
          );

          skipped++;
          continue;
        }

        if (
          isHashed(pass)
        ) {
          console.log(
            `Already Hashed: ${username}`
          );

          skipped++;
          continue;
        }

        const hash =
          await bcrypt.hash(
            pass,
            SALT_ROUNDS
          );

        if (!DRY_RUN) {
          await db.query(
            `
            UPDATE users
            SET password=?
            WHERE id=?
            `,
            [
              hash,
              user.id
            ]
          );
        }

        console.log(
          `Converted: ${username}`
        );

        converted++;
      } catch {
        console.log(
          `Failed: ${user.username}`
        );

        failed++;
      }
    }

    if (DRY_RUN) {
      await db.rollback();
    } else {
      await db.commit();
    }

    console.log(
      "\n======================"
    );

    console.log(
      `Converted: ${converted}`
    );

    console.log(
      `Skipped: ${skipped}`
    );

    console.log(
      `Failed: ${failed}`
    );

    console.log(
      DRY_RUN
        ? "Dry Run Done ✅"
        : "Migration Done ✅"
    );

    await db.end();
  } catch (err) {
    console.error(
      "Migration Error:",
      err.message
    );

    if (db) {
      try {
        await db.rollback();
      } catch {}

      try {
        await db.end();
      } catch {}
    }

    process.exit(1);
  }
}

run();