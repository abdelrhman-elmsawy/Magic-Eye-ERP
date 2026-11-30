const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-user-roles-"));
process.env.DB_FILE = path.join(directory, "user-roles.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "role-management-admin";
process.env.ADMIN_PASS = "RoleManagementPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const admin = db.get("SELECT id, token_version FROM users WHERE username=?", [process.env.ADMIN_USER]);
const adminToken = jwt.sign(
  { id: admin.id, token_version: Number(admin.token_version || 0) },
  process.env.JWT_SECRET,
  { algorithm: "HS256", expiresIn: "1h" }
);
const managerId = db.run(
  "INSERT INTO users (username,password,role,branch_id,is_active) VALUES (?,?,?,?,1)",
  ["role-management-manager","unused","manager",1]
).lastInsertRowid;
const manager = db.get("SELECT id,token_version FROM users WHERE id=?", [managerId]);
const managerToken = jwt.sign(
  { id: manager.id, token_version: Number(manager.token_version || 0) },
  process.env.JWT_SECRET,
  { algorithm: "HS256", expiresIn: "1h" }
);

const app = express();
app.use(express.json());
app.use("/api/users", require("../routes/userRoutes"));
let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api/users";
});

async function request(method, path, token, body) {
  const response = await fetch(baseUrl + path, {
    method,
    headers: {
      authorization: "Bearer " + token,
      ...(body ? { "content-type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  return { response, body: await response.json() };
}

test("administrator can create every non-owner supported role without role fallback", async () => {
  for (const role of ["manager", "cashier", "storekeeper", "accountant", "staff"]) {
    const username = "created-" + role;
    const result = await request("POST", "/", adminToken, {
      username,
      password: "TestPassword123",
      role
    });
    assert.equal(result.response.status, 200, role + ": " + JSON.stringify(result.body));
    const saved = db.get("SELECT role FROM users WHERE username=?", [username]);
    assert.equal(saved.role, role);
  }
});

test("unsupported role creation is explicitly rejected and never stored as staff", async () => {
  const before = db.get("SELECT COUNT(*) AS count FROM users").count;
  const result = await request("POST", "/", adminToken, {
    username: "created-invalid-role",
    password: "TestPassword123",
    role: "cashier-plus"
  });
  assert.equal(result.response.status, 400);
  assert.match(result.body.message, /unsupported role/i);
  assert.equal(db.get("SELECT COUNT(*) AS count FROM users").count, before);
  assert.equal(db.get("SELECT id FROM users WHERE username=?", ["created-invalid-role"]), undefined);
});

test("admin cannot assign owner-controlled roles", async () => {
  for (const role of ["owner", "superadmin"]) {
    const result = await request("POST", "/", adminToken, {
      username: "created-" + role,
      password: "TestPassword123",
      role
    });
    assert.equal(result.response.status, 403, role);
    assert.equal(db.get("SELECT id FROM users WHERE username=?", ["created-" + role]), undefined);
  }
});

test("unsupported role update is rejected without changing the existing role", async () => {
  const result = await request("POST", "/", adminToken, {
    username: "role-update-target",
    password: "TestPassword123",
    role: "cashier"
  });
  assert.equal(result.response.status, 200);
  const target = db.get("SELECT id FROM users WHERE username=?", ["role-update-target"]);

  const update = await request("PUT", "/" + target.id, adminToken, { role: "unknown-role" });
  assert.equal(update.response.status, 400);
  assert.match(update.body.message, /unsupported role/i);
  assert.equal(db.get("SELECT role FROM users WHERE id=?", [target.id]).role, "cashier");
});

test("manager cannot access full-admin user-management routes", async () => {
  const result = await request("GET", "/", managerToken);
  assert.equal(result.response.status, 403);
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
