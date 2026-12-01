"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("Windows packages never include a local or ignored database seed", () => {
  const packageJson = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../../package.json"), "utf8")
  );
  const files = packageJson.build?.files || [];

  assert.ok(files.includes("!backend/database*"), "database files stay excluded");
  assert.ok(
    !files.some((entry) => entry === "backend/database-seed.db" || entry.startsWith("backend/database")),
    "no explicit database seed inclusion may override the database exclusion"
  );
});
