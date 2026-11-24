require("dotenv").config({ path: require("path").join(__dirname, ".env") });

const bcrypt = require("bcryptjs");
const ROUNDS = Number(process.env.BCRYPT_ROUNDS) || 12;

function clean(value) { return String(value || "").trim(); }
function validUsername(value) { return /^[a-zA-Z0-9_]{3,30}$/.test(value); }
function validPassword(value) { return typeof value === "string" && value.length >= 12; }

async function seed() {
  let db;
  try {
    if (process.argv.includes("--reset")) {
      throw new Error("The destructive --reset mode has been removed. Use the guarded reset-password utility for one existing administrator account.");
    }

    const adminUsername = clean(process.env.ADMIN_USER);
    const adminPassword = process.env.ADMIN_PASS || "";
    if (!validUsername(adminUsername) || !validPassword(adminPassword)) {
      throw new Error("Set ADMIN_USER (3-30 letters, numbers or underscores) and ADMIN_PASS (at least 12 characters) in backend/.env before seeding.");
    }

    const hasStaffUsername = Boolean(clean(process.env.STAFF_USER));
    const hasStaffPassword = Boolean(process.env.STAFF_PASS);
    if (hasStaffUsername !== hasStaffPassword) throw new Error("Set both STAFF_USER and STAFF_PASS, or leave both unset.");

    const users = [{ username: adminUsername, password: adminPassword, role: "admin" }];
    if (hasStaffUsername) {
      const username = clean(process.env.STAFF_USER);
      const password = process.env.STAFF_PASS;
      if (!validUsername(username) || !validPassword(password)) {
        throw new Error("STAFF_USER must be valid and STAFF_PASS must contain at least 12 characters.");
      }
      users.push({ username, password, role: "staff" });
    }

    // Load and initialize the application database only after the required
    // explicit credentials have been validated.
    const database = require("./db");
    db = database.raw;
    const preparedUsers = await Promise.all(users.map(async (user) => ({
      username: user.username,
      role: user.role,
      hash: await bcrypt.hash(user.password, ROUNDS)
    })));

    db.transaction(() => {
      for (const user of preparedUsers) {
        const exists = db.prepare("SELECT id FROM users WHERE LOWER(username)=LOWER(?) LIMIT 1").get(user.username);
        if (exists) {
          console.log("Skipped existing account: " + user.username);
          continue;
        }
        db.prepare("INSERT INTO users (username, password, role, is_active, branch_id, last_seen) VALUES (?, ?, ?, 1, 1, CURRENT_TIMESTAMP)")
          .run(user.username, user.hash, user.role);
        console.log("Created " + user.role + " account: " + user.username);
      }
    }).immediate();

    console.log("Seed completed. Existing accounts were not modified.");
  } catch (error) {
    console.error("Seed failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (db?.open) db.close();
  }
}

seed();
