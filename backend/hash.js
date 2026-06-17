require("dotenv").config();

const bcrypt =
  require("bcryptjs");

/* ==================================
   HELPERS
================================== */

function usage() {
  console.log(`
Usage:

Generate hash:
node hash.js yourPassword
node hash.js "My Pass" 10

Verify:
node hash.js verify yourPassword yourHash
`);
}

function validRounds(v) {
  return (
    v >= 4 &&
    v <= 15
  );
}

/* ==================================
   MAIN
================================== */

async function run() {
  try {
    const mode =
      process.argv[2];

    /* ==========================
       VERIFY MODE
    ========================== */

    if (
      mode ===
      "verify"
    ) {
      const password =
        process.argv[3];

      const hash =
        process.argv[4];

      if (
        !password ||
        !hash
      ) {
        usage();
        return;
      }

      const ok =
        await bcrypt.compare(
          password,
          hash
        );

      console.log(
        ok
          ? "✅ Match"
          : "❌ Not Match"
      );

      return;
    }

    /* ==========================
       HASH MODE
    ========================== */

    const password =
      process.argv[2];

    const rounds =
      Number(
        process.argv[3]
      ) ||
      Number(
        process.env
          .BCRYPT_ROUNDS
      ) ||
      10;

    if (!password) {
      usage();
      return;
    }

    if (
      !validRounds(
        rounds
      )
    ) {
      console.log(
        "❌ Rounds must be between 4 and 15"
      );
      return;
    }

    const hash =
      await bcrypt.hash(
        String(
          password
        ),
        rounds
      );

    console.log(
      "\n🔁 Rounds:",
      rounds
    );

    console.log(
      "\n🔐 Hash:\n"
    );

    console.log(
      hash
    );

    console.log(
      "\n✅ Done\n"
    );
  } catch (err) {
    console.error(
      "❌ Error:",
      err.message
    );

    process.exit(1);
  }
}

run();