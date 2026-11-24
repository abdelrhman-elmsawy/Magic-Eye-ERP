const test = require("node:test");
const assert = require("node:assert/strict");
const { getAllowedClientOrigins } = require("../utils/clientOrigins");

test("allows the explicit Electron development origin alongside browser localhost", () => {
  assert.deepEqual(
    getAllowedClientOrigins({ ELECTRON_APP_ORIGIN: "http://127.0.0.1:3000" }),
    ["http://localhost:3000", "http://127.0.0.1:3000"]
  );
});

test("allows the packaged Electron custom origin", () => {
  assert.deepEqual(
    getAllowedClientOrigins({ CLIENT_URLS: "https://example.test,http://localhost:3000", ELECTRON_APP_ORIGIN: "magic-eye://erp" }),
    ["https://example.test", "http://localhost:3000", "magic-eye://erp"]
  );
});

test("does not duplicate an Electron origin already configured", () => {
  assert.deepEqual(
    getAllowedClientOrigins({ CLIENT_URLS: "http://127.0.0.1:3000", ELECTRON_APP_ORIGIN: "http://127.0.0.1:3000" }),
    ["http://127.0.0.1:3000"]
  );
});
