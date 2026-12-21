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
  staff: makeToken(localStaffId),
  branchTwo: makeToken(branchTwoUserId)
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

test("only owners can manage business activities and map verified branches", async () => {
  const deniedList = await request("/activities", "admin");
  assert.equal(deniedList.response.status, 403);
  const deniedInvalidRange = await request("/activities?startDate=bad", "admin");
  assert.equal(deniedInvalidRange.response.status, 403);
  const deniedBranchScope = await request("/activities?branchId=2", "admin");
  assert.equal(deniedBranchScope.response.status, 403);
  const deniedCreate = await request("/activities", "admin", "POST", {
    code: "RETAIL",
    name: "Retail"
  });
  assert.equal(deniedCreate.response.status, 403);

  const created = await request("/activities", "owner", "POST", {
    code: "retail",
    name: "Retail"
  });
  assert.equal(created.response.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.data.code, "RETAIL");
  const activityId = created.body.data.id;

  const duplicate = await request("/activities", "owner", "POST", {
    code: "RETAIL",
    name: "Duplicate Retail"
  });
  assert.equal(duplicate.response.status, 409);

  const invalidBranch = await request("/999999/activity", "owner", "PATCH", {
    activity_id: activityId
  });
  assert.equal(invalidBranch.response.status, 404);

  const assigned = await request("/2/activity", "owner", "PATCH", {
    activity_id: activityId
  });
  assert.equal(assigned.response.status, 200, JSON.stringify(assigned.body));
  assert.equal(assigned.body.data.activity_id, activityId);
  assert.equal(assigned.body.data.activity_name, "Retail");

  const branchTwoLocal = await request("/", "branchTwo");
  assert.deepEqual(branchTwoLocal.body.data.map((item) => item.id), [2]);
  assert.equal(branchTwoLocal.body.data[0].activity_name, "Retail");

  const local = await request("/", "staff");
  assert.deepEqual(local.body.data.map((item) => item.id), [1]);
  assert.equal(local.body.data[0].activity_id, null);

  const activityProduct = db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 75, 50, 4, 0, 2)",
    ["Activity Summary Product"]
  ).lastInsertRowid;
  db.run(
    "INSERT INTO sales (product_id, product_name, customer_name, quantity, unit_price, total, profit, branch_id) VALUES (?, ?, ?, 2, 75, 150, 50, 2)",
    [activityProduct, "Activity Summary Product", "Activity Summary Customer"]
  );

  const secondActivityResponse = await request("/activities", "owner", "POST", {
    code: "WHOLESALE",
    name: "Wholesale"
  });
  assert.equal(secondActivityResponse.response.status, 201);
  const secondActivityId = secondActivityResponse.body.data.id;
  const secondActivityBranch = await request("/1/activity", "owner", "PATCH", {
    activity_id: secondActivityId
  });
  assert.equal(secondActivityBranch.response.status, 200);
  assert.equal(secondActivityBranch.body.data.activity_name, "Wholesale");
  const secondActivityProduct = db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 30, 20, 2, 0, 1)",
    ["Second Activity Summary Product"]
  ).lastInsertRowid;
  db.run(
    "INSERT INTO sales (product_id, product_name, customer_name, quantity, unit_price, total, profit, branch_id) VALUES (?, ?, ?, 1, 30, 30, 10, 1)",
    [secondActivityProduct, "Second Activity Summary Product", "Second Activity Customer"]
  );

  const activityList = await request("/activities", "owner");
  const activitySummary = activityList.body.data.find((item) => item.id === activityId);
  const secondActivitySummary = activityList.body.data.find((item) => item.id === secondActivityId);
  assert.equal(activitySummary.branch_count, 1);
  assert.equal(activitySummary.active_branch_count, 1);
  assert.equal(activitySummary.sales_count, 1);
  assert.equal(activitySummary.sales_total, 150);
  assert.equal(activitySummary.product_count, 1);
  assert.equal(activitySummary.stock_units, 4);
  assert.equal(secondActivitySummary.sales_count, 1);
  assert.equal(secondActivitySummary.sales_total, 30);
  const currentDate = db.get("SELECT date('now', 'localtime') AS value").value;
  const currentRange = await request("/activities?startDate=" + currentDate + "&endDate=" + currentDate, "owner");
  assert.equal(currentRange.response.status, 200, JSON.stringify(currentRange.body));
  assert.equal(currentRange.body.range.startDate, currentDate);
  assert.equal(currentRange.body.range.endDate, currentDate);
  assert.equal(currentRange.body.data.find((item) => item.id === activityId).sales_total, 150);
  const previousDate = db.get("SELECT date(?, '-1 day') AS value", [currentDate]).value;
  const previousRange = await request("/activities?startDate=" + previousDate + "&endDate=" + previousDate, "owner");
  assert.equal(previousRange.response.status, 200);
  assert.equal(previousRange.body.data.find((item) => item.id === activityId).sales_count, 0);
  assert.equal(previousRange.body.data.find((item) => item.id === activityId).sales_total, 0);
  const branchScoped = await request("/activities?branchId=2&startDate=" + currentDate + "&endDate=" + currentDate, "owner");
  assert.equal(branchScoped.response.status, 200, JSON.stringify(branchScoped.body));
  assert.deepEqual(branchScoped.body.scope, { branchId: 2 });
  assert.equal(branchScoped.body.data.find((item) => item.id === activityId).branch_count, 1);
  assert.equal(branchScoped.body.data.find((item) => item.id === activityId).sales_total, 150);
  assert.equal(branchScoped.body.data.find((item) => item.id === secondActivityId).branch_count, 0);
  assert.equal(branchScoped.body.data.find((item) => item.id === secondActivityId).sales_count, 0);
  assert.equal((await request("/activities?branchId=invalid", "owner")).response.status, 400);
  assert.equal((await request("/activities?branchId=999999", "owner")).response.status, 404);
  assert.equal((await request("/activities?branchId=3", "owner")).response.status, 409);
  const incompleteRange = await request("/activities?startDate=" + currentDate, "owner");
  assert.equal(incompleteRange.response.status, 400);
  const excessiveRange = await request("/activities?startDate=2024-01-01&endDate=2025-01-01", "owner");
  assert.equal(excessiveRange.response.status, 400);
  assert.equal((await request("/", "staff")).body.data[0].activity_name, "Wholesale");

  const inUse = await request("/activities/" + activityId, "owner", "PATCH", {
    is_active: false
  });
  assert.equal(inUse.response.status, 409);
  assert.equal(inUse.body.code, "ACTIVITY_IN_USE");

  const cleared = await request("/2/activity", "owner", "PATCH", { activity_id: null });
  assert.equal(cleared.response.status, 200);
  assert.equal(cleared.body.data.activity_id, null);

  const mappedBranchThree = await request("/3/activity", "owner", "PATCH", {
    activity_id: activityId
  });
  assert.equal(mappedBranchThree.response.status, 200);
  const inactiveBranch = await request("/3", "owner", "PATCH", { is_active: false });
  assert.equal(inactiveBranch.response.status, 200);
  const cannotMapInactiveBranch = await request("/3/activity", "owner", "PATCH", {
    activity_id: activityId
  });
  assert.equal(cannotMapInactiveBranch.response.status, 409);
  const clearInactiveBranch = await request("/3/activity", "owner", "PATCH", { activity_id: null });
  assert.equal(clearInactiveBranch.response.status, 200);
  assert.equal(clearInactiveBranch.body.data.activity_id, null);

  const deactivated = await request("/activities/" + activityId, "owner", "PATCH", {
    name: "Retail trade",
    is_active: false
  });
  assert.equal(deactivated.response.status, 200, JSON.stringify(deactivated.body));
  assert.equal(deactivated.body.data.name, "Retail trade");
  assert.equal(deactivated.body.data.is_active, 0);

  const inactiveAssignment = await request("/2/activity", "owner", "PATCH", {
    activity_id: activityId
  });
  assert.equal(inactiveAssignment.response.status, 409);

  const reactivated = await request("/activities/" + activityId, "owner", "PATCH", {
    is_active: true
  });
  assert.equal(reactivated.response.status, 200);
  assert.equal(reactivated.body.data.is_active, 1);
});


test("owner can preview unassigned legacy records without exposing another branch", async () => {
  const product = db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 25, 10, 4, 0, NULL)",
    ["Legacy Mapping Product"]
  ).lastInsertRowid;
  const customer = db.run(
    "INSERT INTO customers (name, phone, address, branch_id) VALUES (?, ?, ?, NULL)",
    ["Legacy Mapping Customer", "01000000000", "Old address"]
  ).lastInsertRowid;
  const sale = db.run(
    "INSERT INTO sales (product_id, customer_id, product_name, customer_name, quantity, unit_price, total, profit, branch_id) VALUES (?, ?, ?, ?, 1, 25, 25, 15, NULL)",
    [product, customer, "Legacy Mapping Product", "Legacy Mapping Customer"]
  ).lastInsertRowid;

  const summary = await request("/legacy/summary", "owner");
  assert.equal(summary.response.status, 200);
  assert.ok(summary.body.data.find((item) => item.table === "products").unassigned >= 1);

  const preview = await request("/legacy/preview/products", "owner");
  assert.equal(preview.response.status, 200);
  assert.ok(preview.body.data.some((item) => item.id === product));
  assert.equal(Object.hasOwn(preview.body.data[0] || {}, "cost_price"), false);

  const blocked = await request("/legacy/summary", "admin");
  assert.equal(blocked.response.status, 403);
  const deniedPreflight = await request("/legacy/preflight", "admin", "POST", {
    branch_id: 1,
    records: [{ table: "products", ids: [product] }]
  });
  assert.equal(deniedPreflight.response.status, 403);

  const logsBeforePreflight = db.get("SELECT COUNT(*) AS count FROM logs").count;
  const backupsBeforePreflight = fs.existsSync(db.backupDirectory)
    ? fs.readdirSync(db.backupDirectory).filter((name) => name.endsWith(".db")).length
    : 0;

  // A dependent sale is blocked until every unassigned parent is explicitly included.
  const blockedPreflight = await request("/legacy/preflight", "owner", "POST", {
    branch_id: 1,
    records: [{ table: "sales", ids: [sale] }]
  });
  assert.equal(blockedPreflight.response.status, 200);
  assert.equal(blockedPreflight.body.data.ready, false);
  assert.ok(blockedPreflight.body.data.blockers.some((item) => item.code === "dependency_not_selected"));
  assert.equal(db.get("SELECT branch_id FROM sales WHERE id=?", [sale]).branch_id, null);
  assert.equal(db.get("SELECT COUNT(*) AS count FROM logs").count, logsBeforePreflight);
  const backupsAfterBlockedPreflight = fs.existsSync(db.backupDirectory)
    ? fs.readdirSync(db.backupDirectory).filter((name) => name.endsWith(".db")).length
    : 0;
  assert.equal(backupsAfterBlockedPreflight, backupsBeforePreflight);

  const validRecords = [
    { table: "sales", ids: [sale] },
    { table: "customers", ids: [customer] },
    { table: "products", ids: [product] }
  ];
  const readyPreflight = await request("/legacy/preflight", "owner", "POST", {
    branch_id: 1,
    records: validRecords
  });
  assert.equal(readyPreflight.response.status, 200);
  assert.equal(readyPreflight.body.data.ready, true);
  assert.equal(readyPreflight.body.data.totalRecords, 3);
  assert.equal(readyPreflight.body.data.blockerCount, 0);
  assert.equal(Object.hasOwn(readyPreflight.body.data, "cost_price"), false);
  assert.equal(Object.hasOwn(readyPreflight.body.data, "profit"), false);
  assert.equal(db.get("SELECT branch_id FROM products WHERE id=?", [product]).branch_id, null);
  assert.equal(db.get("SELECT branch_id FROM customers WHERE id=?", [customer]).branch_id, null);
  assert.equal(db.get("SELECT branch_id FROM sales WHERE id=?", [sale]).branch_id, null);
  assert.equal(db.get("SELECT COUNT(*) AS count FROM logs").count, logsBeforePreflight);
  const backupsAfterReadyPreflight = fs.existsSync(db.backupDirectory)
    ? fs.readdirSync(db.backupDirectory).filter((name) => name.endsWith(".db")).length
    : 0;
  assert.equal(backupsAfterReadyPreflight, backupsBeforePreflight);

  // The sale cannot be assigned before its linked product and customer.
  const failedAssignment = await request("/legacy/assign", "owner", "POST", {
    branch_id: 1,
    records: [{ table: "sales", ids: [sale] }]
  });
  assert.equal(failedAssignment.response.status, 409);
  assert.equal(db.get("SELECT branch_id FROM sales WHERE id=?", [sale]).branch_id, null);

  const assigned = await request("/legacy/assign", "owner", "POST", {
    branch_id: 1,
    records: [
      { table: "sales", ids: [sale] },
      { table: "customers", ids: [customer] },
      { table: "products", ids: [product] }
    ]
  });
  assert.equal(assigned.response.status, 200, JSON.stringify(assigned.body));
  assert.equal(assigned.body.totalAssigned, 3);
  assert.equal(db.get("SELECT branch_id FROM products WHERE id=?", [product]).branch_id, 1);
  assert.equal(db.get("SELECT branch_id FROM customers WHERE id=?", [customer]).branch_id, 1);
  assert.equal(db.get("SELECT branch_id FROM sales WHERE id=?", [sale]).branch_id, 1);
});

test("preflight accepts dependencies already owned by the target branch and blocks missing or assigned selections", async () => {
  const product = db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 25, 10, 4, 0, 1)",
    ["Existing Target Product"]
  ).lastInsertRowid;
  const customer = db.run(
    "INSERT INTO customers (name, phone, address, branch_id) VALUES (?, ?, ?, 1)",
    ["Existing Target Customer", "01000000003", "Target branch"]
  ).lastInsertRowid;
  const sale = db.run(
    "INSERT INTO sales (product_id, customer_id, product_name, customer_name, quantity, unit_price, total, profit, branch_id) VALUES (?, ?, ?, ?, 1, 25, 25, 15, NULL)",
    [product, customer, "Existing Target Product", "Existing Target Customer"]
  ).lastInsertRowid;

  const ready = await request("/legacy/preflight", "owner", "POST", {
    branch_id: 1,
    records: [{ table: "sales", ids: [sale] }]
  });
  assert.equal(ready.response.status, 200);
  assert.equal(ready.body.data.ready, true);
  assert.equal(ready.body.data.blockerCount, 0);

  const missing = await request("/legacy/preflight", "owner", "POST", {
    branch_id: 1,
    records: [{ table: "products", ids: [99999999] }]
  });
  assert.equal(missing.response.status, 200);
  assert.equal(missing.body.data.ready, false);
  assert.ok(missing.body.data.blockers.some((item) =>
    item.code === "record_missing" && item.recordId === 99999999
  ));

  const alreadyAssigned = await request("/legacy/preflight", "owner", "POST", {
    branch_id: 1,
    records: [{ table: "products", ids: [product] }]
  });
  assert.equal(alreadyAssigned.response.status, 200);
  assert.equal(alreadyAssigned.body.data.ready, false);
  assert.ok(alreadyAssigned.body.data.blockers.some((item) =>
    item.code === "record_already_assigned" && item.recordId === product
  ));

  assert.equal(db.get("SELECT branch_id FROM sales WHERE id=?", [sale]).branch_id, null);
});

test("legacy assignment rejects invalid tables, duplicate IDs, and oversized payloads", async () => {
  const invalidTable = await request("/legacy/assign", "owner", "POST", {
    branch_id: 1,
    records: [{ table: "users", ids: [1] }]
  });
  assert.equal(invalidTable.response.status, 400);

  const duplicate = await request("/legacy/assign", "owner", "POST", {
    branch_id: 1,
    records: [{ table: "products", ids: [1, 1] }]
  });
  assert.equal(duplicate.response.status, 400);

  const oversized = await request("/legacy/assign", "owner", "POST", {
    branch_id: 1,
    records: [{ table: "products", ids: Array.from({ length: 501 }, (_, index) => index + 1) }]
  });
  assert.equal(oversized.response.status, 400);
});

test("legacy assignment rejects cross-branch references and rolls back every row", async () => {
  const product = db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 25, 10, 4, 0, NULL)",
    ["Legacy Cross Branch Product"]
  ).lastInsertRowid;
  const customer = db.run(
    "INSERT INTO customers (name, phone, address, branch_id) VALUES (?, ?, ?, NULL)",
    ["Legacy Cross Branch Customer", "01000000001", "Old address"]
  ).lastInsertRowid;
  const sale = db.run(
    "INSERT INTO sales (product_id, customer_id, product_name, customer_name, quantity, unit_price, total, profit, branch_id) VALUES (?, ?, ?, ?, 1, 25, 25, 15, NULL)",
    [product, customer, "Legacy Cross Branch Product", "Legacy Cross Branch Customer"]
  ).lastInsertRowid;

  // Make the target sale branch conflict with one of its parent records.
  db.run("UPDATE customers SET branch_id=2 WHERE id=?", [customer]);
  const preflight = await request("/legacy/preflight", "owner", "POST", {
    branch_id: 1,
    records: [
      { table: "products", ids: [product] },
      { table: "sales", ids: [sale] }
    ]
  });
  assert.equal(preflight.response.status, 200);
  assert.equal(preflight.body.data.ready, false);
  assert.ok(preflight.body.data.blockers.some((item) => item.code === "cross_branch_dependency"));

  const result = await request("/legacy/assign", "owner", "POST", {
    branch_id: 1,
    records: [
      { table: "products", ids: [product] },
      { table: "sales", ids: [sale] }
    ]
  });
  assert.equal(result.response.status, 409);
  assert.equal(db.get("SELECT branch_id FROM products WHERE id=?", [product]).branch_id, null);
  assert.equal(db.get("SELECT branch_id FROM sales WHERE id=?", [sale]).branch_id, null);
});


test("assignment rechecks a successful preflight and rolls back when a dependency changes", async () => {
  const product = db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 25, 10, 4, 0, NULL)",
    ["Stale Check Product"]
  ).lastInsertRowid;
  const customer = db.run(
    "INSERT INTO customers (name, phone, address, branch_id) VALUES (?, ?, ?, NULL)",
    ["Stale Check Customer", "01000000002", "Old address"]
  ).lastInsertRowid;
  const sale = db.run(
    "INSERT INTO sales (product_id, customer_id, product_name, customer_name, quantity, unit_price, total, profit, branch_id) VALUES (?, ?, ?, ?, 1, 25, 25, 15, NULL)",
    [product, customer, "Stale Check Product", "Stale Check Customer"]
  ).lastInsertRowid;
  const records = [
    { table: "products", ids: [product] },
    { table: "customers", ids: [customer] },
    { table: "sales", ids: [sale] }
  ];

  const preflight = await request("/legacy/preflight", "owner", "POST", {
    branch_id: 1,
    records
  });
  assert.equal(preflight.response.status, 200);
  assert.equal(preflight.body.data.ready, true);

  // Simulate an owner changing the target relationship after the preflight.
  db.run("UPDATE customers SET branch_id=2 WHERE id=?", [customer]);
  const result = await request("/legacy/assign", "owner", "POST", {
    branch_id: 1,
    records
  });
  assert.equal(result.response.status, 409);
  assert.equal(result.body.code, "LEGACY_PREFLIGHT_STALE");
  assert.equal(db.get("SELECT branch_id FROM products WHERE id=?", [product]).branch_id, null);
  assert.equal(db.get("SELECT branch_id FROM sales WHERE id=?", [sale]).branch_id, null);
  assert.equal(db.get("SELECT branch_id FROM customers WHERE id=?", [customer]).branch_id, 2);
});

test("legacy preview supports bounded pagination beyond the first 100 rows", async () => {
  for (let index = 0; index < 5; index += 1) {
    db.run(
      "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, 10, 5, 1, 0, NULL)",
      ["Paged Legacy Product " + index]
    );
  }

  const page = await request("/legacy/preview/products?limit=2&offset=2", "owner");
  assert.equal(page.response.status, 200);
  assert.equal(page.body.pagination.limit, 2);
  assert.equal(page.body.pagination.offset, 2);
  assert.equal(page.body.data.length, 2);
  assert.equal(page.body.pagination.nextOffset, 4);

  const invalid = await request("/legacy/preview/products?offset=-1", "owner");
  assert.equal(invalid.response.status, 400);
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
