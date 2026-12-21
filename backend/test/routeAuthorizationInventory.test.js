"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-route-inventory-"));
process.env.DB_FILE = path.join(directory, "route-inventory.db");
process.env.APP_DATA_DIR = path.join(directory, "application-data");
process.env.JWT_SECRET = "route-inventory-test-secret-with-at-least-32-characters";
process.env.ADMIN_USER = "route-inventory-admin";
process.env.ADMIN_PASS = "RouteInventoryPassword123";
process.env.NODE_ENV = "test";

const auth = require("../middleware/auth");
const branchContext = require("../middleware/branchContext");
const fullAdmin = require("../middleware/fullAdmin");
const routeModules = [
  ["branchRoutes", false],
  ["authRoutes", false],
  ["productRoutes", true],
  ["salesRoutes", true],
  ["purchaseRoutes", true],
  ["customerRoutes", true],
  ["supplierRoutes", true],
  ["userRoutes", true],
  ["installmentRoutes", true],
  ["dashboardRoutes", true],
  ["searchRoutes", true],
  ["systemRoutes", false]
];

test("all mounted route modules protect endpoints with authentication except the public login", () => {
  let totalRoutes = 0;

  for (const [moduleName, requiresBranchContext] of routeModules) {
    const router = require("../routes/" + moduleName);
    const routes = router.stack.filter((layer) => layer.route);
    assert.ok(routes.length > 0, moduleName + " must expose routes");

    for (const layer of routes) {
      totalRoutes += 1;
      const route = layer.route;
      const methods = Object.keys(route.methods).filter((method) => route.methods[method]);
      const isPublicLogin = moduleName === "authRoutes" &&
        route.path === "/login" &&
        methods.length === 1 &&
        methods[0] === "post";

      const handlers = route.stack.map((item) => item.handle);
      assert.equal(
        handlers.includes(auth),
        !isPublicLogin,
        moduleName + " " + methods.join(",").toUpperCase() + " " + route.path + " authentication"
      );

      if (requiresBranchContext) {
        assert.ok(
          handlers.includes(branchContext),
          moduleName + " " + methods.join(",").toUpperCase() + " " + route.path +
            " must resolve its branch from the authenticated user or an owner selection"
        );
      }
    }
  }

  assert.equal(routeModules.length, 12);
  assert.ok(totalRoutes >= 60, "the mounted route inventory should cover every current API route");

  const getRoute = (router, method, routePath) =>
    router.stack.find((layer) =>
      layer.route &&
      layer.route.path === routePath &&
      layer.route.methods[method]
    );

  const hasNamedHandler = (layer, name) =>
    Boolean(layer?.route?.stack.some((item) => item.handle.name === name));

  const branchRouter = require("../routes/branchRoutes");
  for (const [method, routePath] of [
    ["post", "/"],
    ["patch", "/:id"],
    ["get", "/legacy/summary"],
    ["get", "/legacy/preview/:table"],
    ["post", "/legacy/assign"]
  ]) {
    const layer = getRoute(branchRouter, method, routePath);
    assert.ok(layer, "branch route exists: " + method + " " + routePath);
    assert.ok(
      hasNamedHandler(layer, "ownerOnly"),
      "branch administration is owner-only: " + method + " " + routePath
    );
  }

  const systemRouter = require("../routes/systemRoutes");
  for (const [method, routePath] of [
    ["get", "/settings"],
    ["put", "/settings"],
    ["post", "/reset-settings"],
    ["post", "/backup"],
    ["get", "/backups"],
    ["get", "/system-info"]
  ]) {
    const layer = getRoute(systemRouter, method, routePath);
    assert.ok(layer, "system route exists: " + method + " " + routePath);
    assert.ok(
      hasNamedHandler(layer, "ownerOnly"),
      "global system data is owner-only: " + method + " " + routePath
    );
  }

  for (const routePath of ["/activity", "/db-stats"]) {
    const layer = getRoute(systemRouter, "get", routePath);
    assert.ok(layer, "branch system route exists: " + routePath);
    const handlers = layer.route.stack.map((item) => item.handle);
    assert.ok(handlers.includes(branchContext), routePath + " must resolve branch context");
    assert.ok(handlers.includes(fullAdmin), routePath + " must require a full administrator");
  }

  const customerRouter = require("../routes/customerRoutes");
  for (const [method, routePath] of [
    ["get", "/history/unlinked"],
    ["post", "/history/link"]
  ]) {
    const layer = getRoute(customerRouter, method, routePath);
    assert.ok(layer, "customer history route exists: " + routePath);
    assert.ok(layer.route.stack.some((item) => item.handle === fullAdmin));
  }

  const userRouter = require("../routes/userRoutes");
  for (const layer of userRouter.stack.filter((item) => item.route)) {
    assert.ok(
      layer.route.stack.some((item) => item.handle === fullAdmin),
      "user administration must require fullAdmin: " + layer.route.path
    );
  }
});

test.after(() => {
  const db = require("../db");
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
