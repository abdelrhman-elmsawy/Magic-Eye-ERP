const test = require("node:test");
const assert = require("node:assert/strict");
const {
  policy,
  roleById,
  normalizeRole,
  getRoleDefinition,
  canAccessPage,
  canAccessResource,
  isFullAdminRole,
  isOperationsAdminRole,
  isOwnerRole,
  canViewFinancialDetails
} = require("../utils/rolePolicy");
const { requireResource, requirePage } = require("../middleware/authorizeResource");

const expectedRoles = [
  "admin",
  "owner",
  "superadmin",
  "manager",
  "cashier",
  "storekeeper",
  "accountant",
  "staff"
];

test("one canonical role registry defines every supported role exactly once", () => {
  assert.deepEqual(policy.roles.map((role) => role.id), expectedRoles);
  assert.equal(new Set(policy.roles.map((role) => role.id)).size, expectedRoles.length);
  assert.deepEqual(policy.ownerControlledRoles, ["owner", "superadmin"]);
  assert.deepEqual(policy.ownerOnlyPages, ["branches", "settings"]);
  for (const role of policy.roles) {
    assert.ok(role.pages.length > 0, role.id);
    assert.ok(role.resources.length > 0, role.id);
    assert.equal(typeof role.fullAdmin, "boolean");
    assert.equal(typeof role.operationsAdmin, "boolean");
    assert.equal(typeof role.canViewFinancialDetails, "boolean");
  }
});

test("personal preferences are available to every supported role while system settings remain owner-only", () => {
  for (const role of expectedRoles) {
    assert.equal(canAccessPage(role, "preferences"), true, role);
    assert.equal(
      canAccessPage(role, "settings"),
      ["owner", "superadmin"].includes(role),
      role
    );
  }
  assert.equal(canAccessPage("unknown", "preferences"), false);
});

test("role normalization is case-insensitive but rejects unsupported roles", () => {
  assert.equal(normalizeRole("  CaShIeR "), "cashier");
  assert.equal(normalizeRole("MANAGER"), "manager");
  assert.equal(normalizeRole(""), null);
  assert.equal(normalizeRole("cashier-admin"), null);
  assert.equal(getRoleDefinition("unknown"), null);
});

test("privileged roles preserve full-admin and owner controls", () => {
  for (const role of ["admin", "owner", "superadmin"]) {
    assert.equal(isFullAdminRole(role), true);
    assert.equal(isOperationsAdminRole(role), true);
    assert.equal(canViewFinancialDetails(role), true);
  }
  assert.equal(isOwnerRole("admin"), false);
  assert.equal(isOwnerRole("owner"), true);
  assert.equal(isOwnerRole("superadmin"), true);
  assert.equal(canAccessPage("admin", "branches"), false);
  assert.equal(canAccessPage("admin", "settings"), false);
  assert.equal(canAccessPage("owner", "branches"), true);
  assert.equal(canAccessPage("superadmin", "settings"), true);
  assert.equal(isFullAdminRole("manager"), false);
  assert.equal(isOperationsAdminRole("manager"), true);
  assert.equal(canViewFinancialDetails("manager"), true);
});

test("operational roles separate visible pages from report data resources", () => {
  assert.equal(canAccessPage("cashier", "products"), true);
  assert.equal(canAccessPage("cashier", "purchases"), false);
  assert.equal(canAccessResource("cashier", "sales"), true);
  assert.equal(canAccessResource("cashier", "purchases"), false);

  assert.equal(canAccessPage("storekeeper", "purchases"), true);
  assert.equal(canAccessResource("storekeeper", "suppliers"), true);
  assert.equal(canAccessResource("storekeeper", "sales"), false);

  assert.equal(canAccessPage("accountant", "reports"), true);
  assert.equal(canAccessPage("accountant", "sales"), false);
  assert.equal(canAccessResource("accountant", "sales"), true);
  assert.equal(canAccessResource("accountant", "purchases"), true);
  assert.equal(canViewFinancialDetails("accountant"), false);

  assert.equal(canAccessPage("manager", "purchases"), false);
  assert.equal(canAccessResource("manager", "purchases"), true);
});

function invoke(middleware, role) {
  const req = { user: { id: 12, role } };
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
  let nextCalled = false;
  middleware(req, res, () => { nextCalled = true; });
  return { req, res, nextCalled };
}

test("resource and page guards deny access independently", () => {
  const deniedPage = invoke(requirePage("purchases"), "cashier");
  assert.equal(deniedPage.res.statusCode, 403);
  assert.equal(deniedPage.nextCalled, false);

  const allowedHiddenResource = invoke(requireResource("purchases"), "accountant");
  assert.equal(allowedHiddenResource.res.statusCode, 200);
  assert.equal(allowedHiddenResource.nextCalled, true);

  const deniedResource = invoke(requireResource("purchases"), "cashier");
  assert.equal(deniedResource.res.statusCode, 403);
  assert.equal(deniedResource.nextCalled, false);
});
