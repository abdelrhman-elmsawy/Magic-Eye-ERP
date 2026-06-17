require("dotenv").config();

const path =
  require("path");

const bcrypt =
  require("bcryptjs");

const Database =
  require(
    "better-sqlite3"
  );

/* ==================================
   CONFIG
================================== */

const DB_PATH =
  path.join(
    __dirname,
    process.env.DB_FILE ||
      "database.db"
  );

const db =
  new Database(
    DB_PATH
  );

function isHash(v) {
  const s = String(
    v || ""
  );

  return (
    s.startsWith(
      "$2a$"
    ) ||
    s.startsWith(
      "$2b$"
    ) ||
    s.startsWith(
      "$2y$"
    )
  );
}

/* ==================================
   MAIN
================================== */

(async () => {
  try {
    const username =
      (
        process.argv[2] ||
        "admin"
      ).toLowerCase();

    const user = db
      .prepare(
        `
        SELECT
          id,
          username,
          password,
          role,
          is_active
        FROM users
        WHERE LOWER(username)=LOWER(?)
        LIMIT 1
        `
      )
      .get(username);

    if (!user) {
      console.log(
        "❌ User not found"
      );
      return;
    }

    console.log(
      "\n📋 DB User:"
    );

    console.log(
      " id       :",
      user.id
    );

    console.log(
      " username :",
      user.username
    );

    console.log(
      " role     :",
      user.role
    );

    console.log(
      " active   :",
      user.is_active
    );

    console.log(
      " password :",
      isHash(
        user.password
      )
          ? "bcrypt hash"
          : "plain text / unknown"
    );

    const envPass =
      process.env
        .ADMIN_PASS;

    const testList = [
      envPass,
      "admin123",
      "admin",
      "Admin123",
      "ChangeThisAdmin123"
    ].filter(Boolean);

    console.log(
      "\n🔍 ADMIN_PASS from .env:",
      JSON.stringify(
        envPass
      )
    );

    console.log(
      "\n🧪 Testing passwords:\n"
    );

    for (const pw of testList) {
      let ok = false;

      if (
        isHash(
          user.password
        )
      ) {
        ok =
          await bcrypt.compare(
            pw,
            user.password
          );
      } else {
        ok =
          pw ===
          user.password;
      }

      console.log(
        ` ${
          ok
            ? "✅"
            : "❌"
        } "${pw}"`
      );
    }

    console.log(
      "\n✅ Use password marked with ✅\n"
    );
  } catch (err) {
    console.error(
      "❌ Error:",
      err.message
    );
  } finally {
    db.close();
  }
})();