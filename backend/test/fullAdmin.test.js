const test = require("node:test");
const assert = require("node:assert/strict");

const fullAdmin = require("../middleware/fullAdmin");

function invoke(user) {
  const req = { user };
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  let nextCalled = false;
  fullAdmin(req, response, () => {
    nextCalled = true;
  });

  return { req, response, nextCalled };
}

test("rejects requests without an authenticated user", () => {
  const { response, nextCalled } = invoke(null);

  assert.equal(response.statusCode, 401);
  assert.equal(nextCalled, false);
});

test("rejects managers from full-admin routes", () => {
  const { response, nextCalled } = invoke({ id: 7, role: "manager" });

  assert.equal(response.statusCode, 403);
  assert.equal(nextCalled, false);
});

test("rejects staff from full-admin routes", () => {
  const { response, nextCalled } = invoke({ id: 8, role: "staff" });

  assert.equal(response.statusCode, 403);
  assert.equal(nextCalled, false);
});

for (const role of ["admin", "owner", "superadmin"]) {
  test(`allows ${role} on full-admin routes`, () => {
    const { req, response, nextCalled } = invoke({ id: 1, role });

    assert.equal(response.statusCode, 200);
    assert.equal(nextCalled, true);
    assert.equal(req.isAdmin, true);
    assert.equal(req.userRole, role);
  });
}
