require("dotenv").config({ path: require("path").join(__dirname, ".env") });

const database = require("./db");

try {
  const result = database.pragma("integrity_check");
  const healthy = Array.isArray(result) && result.length > 0 && result.every((row) => row.integrity_check === "ok");
  if (!healthy) throw new Error("SQLite integrity check failed after schema initialization.");
  console.log("Database schema initialization and migrations completed; SQLite integrity check passed.");
} catch (error) {
  console.error("Database migration check failed:", error.message);
  process.exitCode = 1;
} finally {
  if (database.raw?.open) database.raw.close();
}
