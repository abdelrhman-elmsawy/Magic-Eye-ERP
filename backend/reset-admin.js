require("dotenv").config({ path: require("path").join(__dirname, ".env") });

const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");

function resolveDatabasePath() {
  const configured = process.env.DB_FILE || "database.db";
  return path.isAbsolute(configured) ? configured : path.join(__dirname, configured);
}

async function run() {
  let db;
  try {
    if (process.env.CONFIRM_ADMIN_PASSWORD_RESET !== "I_UNDERSTAND_THIS_RESETS_ONE_ACCOUNT") {
      throw new Error("Set CONFIRM_ADMIN_PASSWORD_RESET=I_UNDERSTAND_THIS_RESETS_ONE_ACCOUNT to authorize this operation.");
    }
    const username = String(process.env.RESET_USERNAME || "").trim();
    const password = process.env.RESET_PASSWORD || "";
    if (!username) throw new Error("RESET_USERNAME is required.");
    if (password.length < 12) throw new Error("RESET_PASSWORD must contain at least 12 characters.");

    const dbPath = resolveDatabasePath();
    if (!fs.existsSync(dbPath)) throw new Error("Database file does not exist; no database was created.");
    db = new Database(dbPath);
    const user = db.prepare("SELECT id, username, role FROM users WHERE LOWER(username)=LOWER(?) LIMIT 1").get(username);
    if (!user) throw new Error("The requested account does not exist; no account was created.");
    if (!["admin", "owner", "superadmin"].includes(String(user.role || "").toLowerCase())) {
      throw new Error("The requested account is not an administrator; no changes were made.");
    }

    const hash = await bcrypt.hash(password, Number(process.env.BCRYPT_ROUNDS) || 12);
    db.transaction(() => {
      db.prepare("UPDATE users SET password=?, token_version=COALESCE(token_version, 0) + 1 WHERE id=?").run(hash, user.id);
    }).immediate();
    console.log("Password updated for account " + user.username + "; existing sessions were revoked.");
  } catch (error) {
    console.error("Password reset failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (db?.open) db.close();
  }
}

run();
