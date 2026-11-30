const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-role-auth-"));
process.env.DB_FILE = path.join(directory, "roles.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "role-auth-bootstrap-admin";
process.env.ADMIN_PASS = "RoleAuthPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const auth = require("../middleware/auth");

const roles = ["admin", "owner", "superadmin", "manager", "cashier", "storekeeper", "accountant", "staff"];
const userIds = Object.fromEntries(roles.map((role) => {
  const id = db.run(
    "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, ?, 1, 1)",
    ["role-auth-user-" + role, "not-used-by-this-test", role]
  ).lastInsertRowid;
  return [role, id];
}));
const unknownId = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, ?, 1, 1)",
  ["role-auth-unknown", "not-used-by-this-test", "legacy-unknown-role"]
).lastInsertRowid;

function invoke(userId) {
  const user = db.get("SELECT id, token_version FROM users WHERE id=?", [userId]);
  const token = jwt.sign(
    { id: user.id, token_version: Number(user.token_version || 0), role: "admin" },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
  const req = { headers: { authorization: "Bearer " + token }, cookies: {} };
  const res = {
    statusCode: 200,
    body: null,
    cleared: false,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    clearCookie() { this.cleared = true; }
  };
  let nextCalled = false;
  auth(req, res, () => { nextCalled = true; });
  return { req, res, nextCalled };
}

for (const role of roles) {
  test("authentication preserves the current database role: " + role, () => {
    const result = invoke(userIds[role]);
    assert.equal(result.res.statusCode, 200);
    assert.equal(result.nextCalled, true);
    assert.equal(result.req.user.role, role);
    assert.equal(result.req.userRole, role);
    assert.equal(result.req.isAdmin, ["admin", "owner", "superadmin"].includes(role));
    assert.equal(result.req.isManager, role === "manager");
  });
}

test("an unsupported stored role is denied instead of silently becoming staff", () => {
  const result = invoke(unknownId);
  assert.equal(result.res.statusCode, 403);
  assert.equal(result.nextCalled, false);
  assert.match(result.res.body.message, /unsupported account role/i);
});

test.after(() => {
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
