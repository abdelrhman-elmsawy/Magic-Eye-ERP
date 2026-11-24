require("dotenv").config({ path: require("path").join(__dirname, ".env") });

const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

function resolveDatabasePath() {
  const configured = process.env.DB_FILE || "database.db";
  return path.isAbsolute(configured) ? configured : path.join(__dirname, configured);
}

function run() {
  const dbPath = resolveDatabasePath();
  if (!fs.existsSync(dbPath)) {
    console.error("Database file not found. Diagnostic exited without creating one.");
    process.exitCode = 1;
    return;
  }

  const username = String(process.argv[2] || "admin").trim();
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    const user = db.prepare("SELECT id, username, role, is_active, token_version FROM users WHERE LOWER(username)=LOWER(?) LIMIT 1").get(username);
    if (!user) {
      console.log("Account not found.");
      process.exitCode = 1;
      return;
    }
    console.log("Account diagnostic:");
    console.log(" id: " + user.id);
    console.log(" username: " + user.username);
    console.log(" role: " + user.role);
    console.log(" active: " + (Number(user.is_active) === 1));
    console.log(" session version: " + Number(user.token_version || 0));
    console.log("Password values and hashes are never displayed or tested.");
  } finally {
    db.close();
  }
}

try { run(); }
catch (error) {
  console.error("Diagnostic failed:", error.message);
  process.exitCode = 1;
}
