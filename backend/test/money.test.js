const test = require("node:test");
const assert = require("node:assert/strict");
const { toCents, fromCents, roundMoney } = require("../utils/money");

test("money helpers normalize decimal values to cents", () => {
  assert.equal(toCents(0.1 + 0.2), 30);
  assert.equal(fromCents(30), 0.3);
  assert.equal(roundMoney(19.999), 20);
  assert.equal(roundMoney(1.005), 1.01);
  assert.equal(roundMoney(-1.005), -1.01);
  assert.equal(roundMoney(1.004999), 1);
  assert.equal(roundMoney(-1.004999), -1);
});

test("money helpers reject non-finite and unsafe values", () => {
  for (const value of [NaN, Infinity, -Infinity, "invalid"]) assert.throws(() => toCents(value), TypeError);
  assert.throws(() => fromCents(Number.MAX_SAFE_INTEGER + 1), TypeError);
});
