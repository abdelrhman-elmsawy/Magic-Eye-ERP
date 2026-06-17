require("dotenv").config();

const bcrypt =
  require("bcryptjs");

const db =
  require("./db");

async function run() {
  try {

    /* =========================
       USERS
    ========================= */

    const users = [
      {
        username:
          "admin",

        password:
          "Asc@123Asc",

        role:
          "admin"
      },

      {
        username:
          "staff",

        password:
          "staff123",

        role:
          "staff"
      }
    ];

    for (const user of users) {

      const hash =
        await bcrypt.hash(
          user.password,
          10
        );

      const exists =
        db.get(
          `
          SELECT id
          FROM users
          WHERE username=?
          `,
          [
            user.username
          ]
        );

      if (exists) {

        db.run(
          `
          UPDATE users
          SET
            password=?,
            role=?,
            is_active=1
          WHERE username=?
          `,
          [
            hash,
            user.role,
            user.username
          ]
        );

        console.log(
          `✅ Updated ${user.username}`
        );

      } else {

        db.run(
          `
          INSERT INTO users
          (
            username,
            password,
            role,
            is_active
          )
          VALUES (?, ?, ?, 1)
          `,
          [
            user.username,
            hash,
            user.role
          ]
        );

        console.log(
          `✅ Created ${user.username}`
        );
      }
    }

    console.log(
      "\n🔥 Users Ready"
    );

    process.exit(0);

  } catch (
    err
  ) {

    console.error(
      err.message
    );

    process.exit(1);
  }
}

run();