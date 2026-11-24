const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-routes-test-"));
process.env.DB_FILE = path.join(directory, "routes.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "routes-test-admin";
process.env.ADMIN_PASS = "RouteTestPassword123";
process.env.NODE_ENV = "test";

const routeNames = [
  "authRoutes", "productRoutes", "salesRoutes", "purchaseRoutes",
  "customerRoutes", "supplierRoutes", "userRoutes", "installmentRoutes",
  "dashboardRoutes", "searchRoutes", "systemRoutes"
];

test("every required API route module loads as an Express router", () => {
  for (const name of routeNames) {
    const router = require("../routes/" + name);
    assert.equal(typeof router, "function", name + " must export a router");
    assert.ok(Array.isArray(router.stack), name + " must expose an Express route stack");
  }
});

test.after(() => {
  const db = require("../db");
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
