const test = require("node:test");
const assert = require("node:assert/strict");
const { isNumber, min, max } = require("../utils/validate");

function invoke(middleware, body) {
  const req = { body };
  const res = {
    statusCode: 200,
    payload: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    }
  };
  let nextCalled = false;
  middleware(req, res, () => {
    nextCalled = true;
  });
  return { res, nextCalled };
}

test("isNumber validates every requested field, not only the first", () => {
  const validate = isNumber("price", "cost_price", "quantity", "min_quantity");
  const valid = invoke(validate, {
    price: "99.50",
    cost_price: "40",
    quantity: "5",
    min_quantity: "1"
  });
  assert.equal(valid.nextCalled, true);

  const invalidSecondField = invoke(validate, {
    price: "99.50",
    cost_price: "not-a-number",
    quantity: "5",
    min_quantity: "1"
  });
  assert.equal(invalidSecondField.nextCalled, false);
  assert.equal(invalidSecondField.res.statusCode, 400);
  assert.match(invalidSecondField.res.payload.message, /cost_price/);
});

test("isNumber rejects non-finite values and non-numeric JSON types", () => {
  const validate = isNumber("quantity");
  for (const value of [Infinity, -Infinity, NaN, true, {}, ""]) {
    const result = invoke(validate, { quantity: value });
    assert.equal(result.nextCalled, false, String(value));
    assert.equal(result.res.statusCode, 400);
  }
});

test("min and max reject non-finite values", () => {
  assert.equal(invoke(min("quantity", 0), { quantity: Infinity }).nextCalled, false);
  assert.equal(invoke(max("quantity", 999999), { quantity: -Infinity }).nextCalled, false);
  assert.equal(invoke(min("quantity", 0), { quantity: "2.5" }).nextCalled, true);
});
