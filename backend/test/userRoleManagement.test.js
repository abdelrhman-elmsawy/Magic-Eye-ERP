const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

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

db.run(
  "INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, 'USER-TEST-2', 'User Test Branch 2', 1, 0)"
);
const branchTwoUserId = db.run(
  "INSERT INTO users (username,password,role,branch_id,is_active) VALUES (?,?,?,?,1)",
  ["branch_two_staff", "unused", "staff", 2]
).lastInsertRowid;
const ownerId = db.run(
  "INSERT INTO users (username,password,role,branch_id,is_active) VALUES (?,?,?,?,1)",
  ["role_management_owner", "unused", "owner", 1]
).lastInsertRowid;
const ownerRow = db.get("SELECT id,token_version FROM users WHERE id=?", [ownerId]);
const ownerToken = jwt.sign(
  { id: ownerRow.id, token_version: Number(ownerRow.token_version || 0) },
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

async function request(method, path, token, body, branchId) {
  const response = await fetch(baseUrl + path, {
    method,
    headers: {
      authorization: "Bearer " + token,
      ...(branchId === undefined ? {} : { "X-Branch-Id": String(branchId) }),
      ...(body ? { "content-type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  return { response, body: await response.json() };
}

test("administrator can create every non-owner supported role without role fallback", async () => {
  for (const role of ["manager", "cashier", "storekeeper", "accountant", "staff"]) {
    const username = "created_" + role;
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

test("usernames are unique regardless of ASCII letter case", async () => {
  const first = await request("POST", "/", adminToken, {
    username: "CaseSafeUser",
    password: "TestPassword123",
    role: "staff"
  });
  assert.equal(first.response.status, 200, JSON.stringify(first.body));

  const duplicate = await request("POST", "/", adminToken, {
    username: "casesafeuser",
    password: "AnotherPassword123",
    role: "staff"
  });
  assert.equal(duplicate.response.status, 400);
  assert.match(duplicate.body.message, /username already exists/i);
  assert.equal(
    db.get("SELECT COUNT(*) AS count FROM users WHERE LOWER(username)=LOWER(?)", ["CaseSafeUser"]).count,
    1
  );
});

test("concurrent user creation with different casing can insert only one account", async () => {
  const attempts = await Promise.all([
    request("POST", "/", adminToken, {
      username: "ConcurrentCaseUser",
      password: "TestPassword123",
      role: "staff"
    }),
    request("POST", "/", adminToken, {
      username: "concurrentcaseuser",
      password: "AnotherPassword123",
      role: "staff"
    })
  ]);

  assert.deepEqual(
    attempts.map((item) => item.response.status).sort(),
    [200, 400]
  );
  assert.equal(
    db.get("SELECT COUNT(*) AS count FROM users WHERE LOWER(username)=LOWER(?)", ["ConcurrentCaseUser"]).count,
    1
  );
});

test("unsupported role creation is explicitly rejected and never stored as staff", async () => {
  const before = db.get("SELECT COUNT(*) AS count FROM users").count;
  const result = await request("POST", "/", adminToken, {
    username: "created_invalid-role",
    password: "TestPassword123",
    role: "cashier-plus"
  });
  assert.equal(result.response.status, 400);
  assert.match(result.body.message, /unsupported role/i);
  assert.equal(db.get("SELECT COUNT(*) AS count FROM users").count, before);
  assert.equal(db.get("SELECT id FROM users WHERE username=?", ["created_invalid-role"]), undefined);
});

test("admin cannot assign owner-controlled roles", async () => {
  for (const role of ["owner", "superadmin"]) {
    const result = await request("POST", "/", adminToken, {
      username: "created_" + role,
      password: "TestPassword123",
      role
    });
    assert.equal(result.response.status, 403, role);
    assert.equal(db.get("SELECT id FROM users WHERE username=?", ["created_" + role]), undefined);
  }
});

test("unsupported role update is rejected without changing the existing role", async () => {
  const result = await request("POST", "/", adminToken, {
    username: "role_update_target",
    password: "TestPassword123",
    role: "cashier"
  });
  assert.equal(result.response.status, 200);
  const target = db.get("SELECT id FROM users WHERE username=?", ["role_update_target"]);

  const update = await request("PUT", "/" + target.id, adminToken, { role: "unknown-role" });
  assert.equal(update.response.status, 400);
  assert.match(update.body.message, /unsupported role/i);
  assert.equal(db.get("SELECT role FROM users WHERE id=?", [target.id]).role, "cashier");
});

test("manager cannot access full-admin user-management routes", async () => {
  const result = await request("GET", "/", managerToken);
  assert.equal(result.response.status, 403);
});


test("local administrators list and manage users only inside their own branch", async () => {
  const listed = await request("GET", "/", adminToken);
  assert.equal(listed.response.status, 200);
  assert.equal(listed.body.data.some((row) => row.id === branchTwoUserId), false);

  const update = await request("PUT", "/" + branchTwoUserId, adminToken, { role: "manager" });
  assert.equal(update.response.status, 404);
  assert.equal(db.get("SELECT role FROM users WHERE id=?", [branchTwoUserId]).role, "staff");

  const password = await request("PUT", "/" + branchTwoUserId + "/password", adminToken, {
    password: "ChangedPassword123"
  });
  assert.equal(password.response.status, 404);

  const deletion = await request("DELETE", "/" + branchTwoUserId, adminToken);
  assert.equal(deletion.response.status, 404);
  assert.equal(db.get("SELECT is_active FROM users WHERE id=?", [branchTwoUserId]).is_active, 1);
});

test("local administrators cannot create users in another branch by changing branch_id", async () => {
  const result = await request("POST", "/", adminToken, {
    username: "admin_cross_branch",
    password: "TestPassword123",
    role: "staff",
    branch_id: 2
  });
  assert.equal(result.response.status, 403);
  assert.equal(db.get("SELECT id FROM users WHERE username=?", ["admin_cross_branch"]), undefined);
});

test("owners can create users in an active branch and select that branch for listing", async () => {
  const created = await request("POST", "/", ownerToken, {
    username: "owner_branch_two",
    password: "TestPassword123",
    role: "staff",
    branch_id: 2
  });
  assert.equal(created.response.status, 200, JSON.stringify(created.body));
  const saved = db.get("SELECT branch_id FROM users WHERE username=?", ["owner_branch_two"]);
  assert.equal(saved.branch_id, 2);

  const branchList = await request("GET", "/", ownerToken, undefined, 2);
  assert.equal(branchList.response.status, 200);
  assert.ok(branchList.body.data.some((row) => row.username === "owner_branch_two"));
  assert.equal(branchList.body.data.some((row) => row.username === process.env.ADMIN_USER), false);
});

test("local administrators cannot switch the user list with a branch header", async () => {
  const result = await request("GET", "/", adminToken, undefined, 2);
  assert.equal(result.response.status, 403);
});

test("user updates reject invalid is_active values without changing the account", async () => {
  const created = await request("POST", "/", adminToken, {
    username: "active_flag_invalid_target",
    password: "TestPassword123",
    role: "staff"
  });
  assert.equal(created.response.status, 200, JSON.stringify(created.body));
  const target = db.get("SELECT id, role, is_active FROM users WHERE username=?", ["active_flag_invalid_target"]);
  assert.deepEqual({ role: target.role, is_active: target.is_active }, { role: "staff", is_active: 1 });

  for (const invalidValue of ["inactive", null, 2, -1, 0.5]) {
    const result = await request("PUT", "/" + target.id, adminToken, { is_active: invalidValue });
    assert.equal(result.response.status, 400, "value: " + JSON.stringify(invalidValue));
    assert.match(result.body.message, /is_active must be a boolean or 0\/1/i);
    assert.deepEqual(
      db.get("SELECT role, is_active FROM users WHERE id=?", [target.id]),
      { role: "staff", is_active: 1 },
      "invalid value must not mutate the target account"
    );
  }
});

test("user updates accept boolean and exact 0/1 active-status values", async () => {
  const created = await request("POST", "/", adminToken, {
    username: "active_flag_valid_target",
    password: "TestPassword123",
    role: "staff"
  });
  assert.equal(created.response.status, 200, JSON.stringify(created.body));
  const target = db.get("SELECT id FROM users WHERE username=?", ["active_flag_valid_target"]);

  for (const [value, expected] of [["0", 0], [true, 1], [0, 0], ["1", 1], [false, 0]]) {
    const result = await request("PUT", "/" + target.id, adminToken, { is_active: value });
    assert.equal(result.response.status, 200, "value: " + JSON.stringify(value));
    assert.equal(
      db.get("SELECT is_active FROM users WHERE id=?", [target.id]).is_active,
      expected,
      "value: " + JSON.stringify(value)
    );
  }
});


test("user detail endpoint returns only the target branch user and never credentials", async () => {
  const local = await request("GET", "/" + branchTwoUserId, adminToken);
  assert.equal(local.response.status, 404);

  const ownerView = await request("GET", "/" + branchTwoUserId, ownerToken, undefined, 2);
  assert.equal(ownerView.response.status, 200, JSON.stringify(ownerView.body));
  assert.equal(ownerView.body.data.id, branchTwoUserId);
  assert.equal(Object.hasOwn(ownerView.body.data, "password"), false);
  assert.equal(Object.hasOwn(ownerView.body.data, "token_version"), false);
});

test("owner can create owner-controlled roles while a local admin cannot", async () => {
  for (const role of ["owner", "superadmin"]) {
    const username = "owner_created_" + role;
    const result = await request("POST", "/", ownerToken, {
      username,
      password: "TestPassword123",
      role
    });
    assert.equal(result.response.status, 200, role + ": " + JSON.stringify(result.body));
    assert.equal(db.get("SELECT role FROM users WHERE username=?", [username]).role, role);
  }
});

test("user update changes the username, preserves omitted status, and rejects case-insensitive duplicates", async () => {
  const first = await request("POST", "/", adminToken, {
    username: "rename_source_user",
    password: "TestPassword123",
    role: "staff"
  });
  const second = await request("POST", "/", adminToken, {
    username: "rename_taken_user",
    password: "TestPassword123",
    role: "staff"
  });
  assert.equal(first.response.status, 200);
  assert.equal(second.response.status, 200);

  const target = db.get("SELECT id, is_active FROM users WHERE username=?", ["rename_source_user"]);
  const renamed = await request("PUT", "/" + target.id, adminToken, {
    username: "RenamedSourceUser",
    role: "cashier"
  });
  assert.equal(renamed.response.status, 200, JSON.stringify(renamed.body));
  assert.deepEqual(
    db.get("SELECT username, role, is_active FROM users WHERE id=?", [target.id]),
    { username: "RenamedSourceUser", role: "cashier", is_active: 1 }
  );

  const duplicate = await request("PUT", "/" + target.id, adminToken, {
    username: "RENAMe_TAKEN_USER"
  });
  assert.equal(duplicate.response.status, 400);
  assert.match(duplicate.body.message, /username already exists/i);
  assert.deepEqual(
    db.get("SELECT username, role, is_active FROM users WHERE id=?", [target.id]),
    { username: "RenamedSourceUser", role: "cashier", is_active: 1 }
  );
});

test("password reset uses its dedicated route, preserves whitespace, and revokes existing sessions", async () => {
  const created = await request("POST", "/", adminToken, {
    username: "password_reset_target",
    password: "OriginalPassword123",
    role: "staff"
  });
  assert.equal(created.response.status, 200);

  const target = db.get("SELECT id, token_version FROM users WHERE username=?", ["password_reset_target"]);
  const targetToken = jwt.sign(
    { id: target.id, token_version: Number(target.token_version || 0) },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
  const beforeVersion = Number(target.token_version || 0);
  const newPassword = "  NewPassword123  ";
  const reset = await request("PUT", "/" + target.id + "/password", adminToken, {
    password: newPassword
  });
  assert.equal(reset.response.status, 200, JSON.stringify(reset.body));

  const saved = db.get("SELECT password, token_version FROM users WHERE id=?", [target.id]);
  assert.equal(await bcrypt.compare(newPassword, saved.password), true);
  assert.equal(Number(saved.token_version), beforeVersion + 1);

  const oldSession = await request("GET", "/", targetToken);
  assert.equal(oldSession.response.status, 401);
});

test("new user creation preserves the exact password entered", async () => {
  const username = "password_whitespace_target";
  const password = "  OriginalPassword123  ";
  const created = await request("POST", "/", adminToken, {
    username,
    password,
    role: "staff"
  });
  assert.equal(created.response.status, 200, JSON.stringify(created.body));

  const saved = db.get("SELECT password FROM users WHERE username=?", [username]);
  assert.equal(await bcrypt.compare(password, saved.password), true);
  assert.equal(await bcrypt.compare(password.trim(), saved.password), false);
});

test("owner self-demotion, self-disable, and self-delete are rejected", async () => {
  // Earlier role-creation coverage added a second owner-controlled account.
  // Deactivate those fixtures so this test exercises the last-active-owner guard.
  db.run(
    "UPDATE users SET is_active=0 WHERE username IN (?, ?)",
    ["owner_created_owner", "owner_created_superadmin"]
  );

  const demotion = await request("PUT", "/" + ownerId, ownerToken, { role: "admin" });
  assert.equal(demotion.response.status, 400);
  assert.match(demotion.body.message, /last active owner/i);

  const disabling = await request("PUT", "/" + ownerId, ownerToken, { is_active: false });
  assert.equal(disabling.response.status, 400);
  assert.match(disabling.body.message, /cannot disable yourself/i);

  const deletion = await request("DELETE", "/" + ownerId, ownerToken);
  assert.equal(deletion.response.status, 400);
  assert.match(deletion.body.message, /cannot delete yourself/i);

  assert.deepEqual(
    db.get("SELECT role, is_active FROM users WHERE id=?", [ownerId]),
    { role: "owner", is_active: 1 }
  );
});

test("primary administrator cannot be renamed, demoted, moved, or disabled", async () => {
  const before = db.get(
    "SELECT id, username, role, branch_id, is_active FROM users WHERE id=1"
  );
  assert.ok(before);

  const renamed = await request("PUT", "/1", adminToken, { username: "renamed_primary_admin" });
  assert.equal(renamed.response.status, 400);

  const demoted = await request("PUT", "/1", adminToken, { role: "staff" });
  assert.equal(demoted.response.status, 400);

  const disabled = await request("PUT", "/1", adminToken, { is_active: false });
  assert.equal(disabled.response.status, 400);

  const moved = await request("PUT", "/1", ownerToken, { branch_id: 2 }, 2);
  assert.equal(moved.response.status, 400);

  assert.deepEqual(
    db.get("SELECT id, username, role, branch_id, is_active FROM users WHERE id=1"),
    before
  );
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
