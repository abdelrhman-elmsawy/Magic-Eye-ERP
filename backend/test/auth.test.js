const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-auth-test-"));
process.env.DB_FILE = path.join(directory, "auth.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "test-admin";
process.env.ADMIN_PASS = "TestPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const auth = require("../middleware/auth");

// This test explicitly uses branch 2; provision a valid active branch first.
db.run("INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, ?, ?, 1, 0)", ["TEST-2", "Test Branch 2"]);

const activeUser = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, ?, ?, ?)",
  ["active-staff", "not-used-by-this-test", "staff", 2, 1]
).lastInsertRowid;
const inactiveUser = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, ?, ?, ?)",
  ["inactive-user", "not-used-by-this-test", "admin", 1, 0]
).lastInsertRowid;
const staleUser = db.run(
  "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, ?, ?, ?, ?)",
  ["stale-session-user", "not-used-by-this-test", "staff", 1, 1]
).lastInsertRowid;

function token(payload, options = {}) {
  const claims = options.omitVersion
    ? payload
    : { token_version: 0, ...payload };
  return jwt.sign(claims, process.env.JWT_SECRET, {
    algorithm: options.algorithm || "HS256",
    ...(options.expiresIn ? { expiresIn: options.expiresIn } : {})
  });
}

function invoke(value) {
  const req = {
    headers: value ? { authorization: `Bearer ${value}` } : {},
    cookies: {}
  };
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

test("rejects requests without a bearer token", () => {
  const result = invoke(null);
  assert.equal(result.res.statusCode, 401);
  assert.equal(result.nextCalled, false);
});

test("rejects malformed and expired JWTs", () => {
  assert.equal(invoke("not-a-jwt").res.statusCode, 401);
  const expired = token({ id: activeUser }, { expiresIn: -1 });
  assert.equal(invoke(expired).res.statusCode, 401);
});

test("rejects correctly signed JWTs that have no expiration claim", () => {
  const nonExpiring = token({ id: activeUser }, { omitVersion: true });
  assert.equal(invoke(nonExpiring).res.statusCode, 401);
});

test("rejects JWTs signed with an algorithm other than HS256", () => {
  const wrongAlgorithm = token({ id: activeUser }, { algorithm: "HS384", expiresIn: "1h" });
  assert.equal(invoke(wrongAlgorithm).res.statusCode, 401);
});

test("rejects legacy tokens without a session version", () => {
  const legacy = token({ id: activeUser }, { omitVersion: true, expiresIn: "1h" });
  assert.equal(invoke(legacy).res.statusCode, 401);
});

test("rejects tokens after the user's session version changes", () => {
  db.run("UPDATE users SET token_version=token_version+1 WHERE id=?", [staleUser]);
  const stale = token({ id: staleUser }, { expiresIn: "1h" });
  assert.equal(invoke(stale).res.statusCode, 401);
});

test("rejects inactive accounts even when the JWT is valid", () => {
  const result = invoke(token({ id: inactiveUser }, { expiresIn: "1h" }));
  assert.equal(result.res.statusCode, 403);
  assert.equal(result.nextCalled, false);
});

test("uses the current database role instead of trusting the role claim in a JWT", () => {
  const result = invoke(token({ id: activeUser, role: "admin" }, { expiresIn: "1h" }));
  assert.equal(result.res.statusCode, 200);
  assert.equal(result.nextCalled, true);
  assert.equal(result.req.user.role, "staff");
  assert.equal(result.req.isAdmin, false);
});

test.after(() => {
  db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
