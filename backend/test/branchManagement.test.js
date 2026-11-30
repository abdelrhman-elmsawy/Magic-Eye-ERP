"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-branch-management-"));
process.env.DB_FILE = path.join(directory, "branch-management.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "branch-management-admin";
process.env.ADMIN_PASS = "BranchManagementPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const router = require("../routes/branchRoutes");

function addUser(username, role, branchId) {
  const result = db.run(
    "INSERT INTO users (username, password, role, branch_id, is_active) VALUES (?, 'unused', ?, ?, 1)",
    [username, role, branchId]
  );
  return result.lastInsertRowid;
}

const ownerId = addUser("branch-owner", "owner", 1);
const localAdminId = addUser("branch-local-admin", "admin", 1);
const localStaffId = addUser("branch-local-staff", "staff", 1);
db.run(
  "INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, 'BRANCH-2', 'Branch Two', 1, 0)"
);
const branchTwoUserId = addUser("branch-two-staff", "staff", 2);

function makeToken(id) {
  const user = db.get("SELECT token_version FROM users WHERE id=?", [id]);
  return jwt.sign(
    { id, token_version: Number(user.token_version || 0) },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
}

const tokens = {
  owner: makeToken(ownerId),
  admin: makeToken(localAdminId),
  staff: makeToken(localStaffId)
};

const app = express();
app.use(express.json());
app.use("/api/branches", router);

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api/branches";
});

async function request(pathname, role, method = "GET", body) {
  const response = await fetch(baseUrl + pathname, {
    method,
    headers: {
      authorization: "Bearer " + tokens[role],
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  return { response, body: await response.json() };
}

test("local users receive only their own active branch", async () => {
  const result = await request("/", "staff");
  assert.equal(result.response.status, 200);
  assert.deepEqual(result.body.data.map((item) => item.id), [1]);
});

test("owner can list active and inactive branch registry entries", async () => {
  const result = await request("/", "owner");
  assert.equal(result.response.status, 200);
  assert.ok(result.body.data.some((item) => item.id === 1));
  assert.ok(result.body.data.some((item) => item.id === 2));
});

test("full administrator role without owner control cannot create a branch", async () => {
  const result = await request("/", "admin", "POST", {
    code: "NEW-BRANCH",
    name: "New Branch"
  });
  assert.equal(result.response.status, 403);
});

test("owner can create a branch with a unique immutable identity", async () => {
  const result = await request("/", "owner", "POST", {
    code: "BRANCH-3",
    name: "Branch Three"
  });
  assert.equal(result.response.status, 201);
  assert.equal(result.body.data.code, "BRANCH-3");
  assert.equal(result.body.data.name, "Branch Three");
});

test("owner cannot deactivate a branch while users or records still belong to it", async () => {
  const result = await request("/2", "owner", "PATCH", { is_active: false });
  assert.equal(result.response.status, 409);
  assert.equal(result.body.code, "BRANCH_IN_USE");
  assert.equal(
    db.get("SELECT is_active FROM branches WHERE id=2").is_active,
    1
  );
  assert.ok(db.get("SELECT id FROM users WHERE id=?", [branchTwoUserId]));
});

test("branch IDs cannot be changed through update payloads", async () => {
  const result = await request("/2", "owner", "PATCH", {
    id: 99,
    name: "Renamed Branch Two"
  });
  assert.equal(result.response.status, 200);
  assert.equal(result.body.data.id, 2);
  assert.equal(result.body.data.name, "Renamed Branch Two");
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
