"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseBranchId,
  resolveSocketBranch,
  branchRoom,
  emitToBranch
} = require("../utils/branchSocket");

const branches = new Map([
  [1, { id: 1 }],
  [2, { id: 2 }],
  [3, null]
]);

const db = {
  get(sql, params) {
    assert.match(sql, /is_active=1/);
    return branches.get(Number(params[0])) || null;
  }
};

test("socket branch resolution binds local users to their assigned active branch", () => {
  assert.equal(resolveSocketBranch(db, { role: "admin", branch_id: 1 }, 1), 1);
  assert.throws(
    () => resolveSocketBranch(db, { role: "staff", branch_id: 1 }, 2),
    /cannot subscribe to another branch/
  );
});

test("only owner-controlled roles can select another active branch", () => {
  assert.equal(resolveSocketBranch(db, { role: "owner", branch_id: 1 }, 2), 2);
  assert.equal(resolveSocketBranch(db, { role: "superadmin", branch_id: 1 }, "2"), 2);
  assert.throws(
    () => resolveSocketBranch(db, { role: "admin", branch_id: 1 }, 2),
    /cannot subscribe to another branch/
  );
});

test("socket branch resolution rejects inactive, unknown, and unassigned branches", () => {
  assert.throws(
    () => resolveSocketBranch(db, { role: "owner", branch_id: 1 }, 3),
    /inactive or unavailable/
  );
  assert.throws(
    () => resolveSocketBranch(db, { role: "owner", branch_id: 1 }, 999),
    /inactive or unavailable/
  );
  assert.throws(
    () => resolveSocketBranch(db, { role: "staff", branch_id: null }),
    /active branch assignment/
  );
  assert.ok(Number.isNaN(parseBranchId("2.5")));
});

test("realtime events are emitted only to the requested branch room", () => {
  const emitted = [];
  const io = {
    to(room) {
      return {
        emit(event) {
          emitted.push({ room, event });
        }
      };
    }
  };

  assert.equal(branchRoom(2), "branch:2");
  assert.equal(emitToBranch(io, 2, "salesUpdated"), true);
  assert.deepEqual(emitted, [{ room: "branch:2", event: "salesUpdated" }]);
  assert.equal(emitToBranch(io, null, "salesUpdated"), false);
});
