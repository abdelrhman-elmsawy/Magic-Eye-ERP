const test = require("node:test");
const assert = require("node:assert/strict");
const { getPagination } = require("../utils/pagination");

test("uses bounded defaults for negative and malformed limits", () => {
  assert.deepEqual(getPagination({ limit: "-1", page: "-9" }), {
    limit: 100,
    page: 1,
    offset: 0
  });
  assert.deepEqual(getPagination({ limit: "NaN", page: "Infinity" }), {
    limit: 100,
    page: 1,
    offset: 0
  });
  assert.deepEqual(getPagination({ limit: "2.5", page: "1.5" }), {
    limit: 100,
    page: 1,
    offset: 0
  });
});

test("caps oversized page sizes and protects offsets from overflow", () => {
  const result = getPagination({ limit: "100000", page: "9007199254740991" });
  assert.equal(result.limit, 500);
  assert.ok(Number.isSafeInteger(result.page));
  assert.ok(Number.isSafeInteger(result.offset));
  assert.ok(result.offset >= 0);
});

test("supports route-specific limits and defaults", () => {
  assert.deepEqual(
    getPagination({ limit: "50", page: "3" }, { maxLimit: 200, defaultLimit: 25 }),
    { limit: 50, page: 3, offset: 100 }
  );
});
