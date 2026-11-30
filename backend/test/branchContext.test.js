"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-branch-context-"));
process.env.DB_FILE = path.join(directory, "branch-context.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "branch-context-admin";
process.env.ADMIN_PASS = "BranchContextPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const branchContext = require("../middleware/branchContext");

db.run(
  "INSERT INTO branches (id, code, name, is_active, is_default) VALUES (2, 'ACTIVE-2', 'Active Branch 2', 1, 0)"
);
db.run(
  "INSERT INTO branches (id, code, name, is_active, is_default) VALUES (3, 'INACTIVE-3', 'Inactive Branch 3', 0, 0)"
);

function invoke(user, headers = {}) {
  const req = { user, headers };
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
  let nextCalled = false;
  branchContext(req, res, () => { nextCalled = true; });
  return { req, res, nextCalled };
}

test("local users are scoped to their authenticated database branch", () => {
  const result = invoke({ id: 20, role: "admin", branch_id: 1 });
  assert.equal(result.nextCalled, true);
  assert.equal(result.req.branchId, 1);
  assert.equal(result.req.branch.name, "Main Branch");
  assert.equal(result.req.canAccessAllBranches, false);
});

test("local users cannot change branch by sending a different header", () => {
  const result = invoke(
    { id: 20, role: "admin", branch_id: 1 },
    { "x-branch-id": "2" }
  );
  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 403);
});

test("owner-controlled roles can select only an active registered branch", () => {
  const result = invoke(
    { id: 21, role: "owner", branch_id: 1 },
    { "x-branch-id": "2" }
  );
  assert.equal(result.nextCalled, true);
  assert.equal(result.req.branchId, 2);
  assert.equal(result.req.canAccessAllBranches, true);
});

test("owner-controlled roles cannot select an inactive placeholder", () => {
  const result = invoke(
    { id: 21, role: "superadmin", branch_id: 1 },
    { "x-branch-id": "3" }
  );
  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 409);
});

test("unassigned and inactive local accounts cannot access branch-scoped resources", () => {
  const noBranch = invoke({ id: 22, role: "staff", branch_id: null });
  const inactive = invoke({ id: 23, role: "manager", branch_id: 3 });
  assert.equal(noBranch.res.statusCode, 409);
  assert.equal(inactive.res.statusCode, 409);
});

test("malformed branch selectors are rejected", () => {
  const result = invoke(
    { id: 21, role: "owner", branch_id: 1 },
    { "x-branch-id": "2.5" }
  );
  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 400);
});

test.after(() => {
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
