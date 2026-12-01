const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { resolvePackagedAssetPath, isAllowedAppNavigation, isAllowedExternalUrl } = require("../../desktop/runtimeSafety");

const buildDirectory = path.join("C:", "Magic Eye", "resources", "app.asar", "build");

test("resolves the packaged entry point and in-root assets", () => {
  assert.equal(resolvePackagedAssetPath(buildDirectory, "magic-eye://erp/"), path.resolve(buildDirectory, "index.html"));
  assert.equal(resolvePackagedAssetPath(buildDirectory, "magic-eye://erp/assets/app.js?v=2"), path.resolve(buildDirectory, "assets", "app.js"));
});

test("rejects encoded traversal, backslash traversal, malformed encoding, and foreign origins", () => {
  for (const url of [
    "magic-eye://erp/%2e%2e/secrets.txt",
    "magic-eye://erp/assets%2f..%2f..%2fsecrets.txt",
    "magic-eye://erp/%5c%5cserver/share",
    "magic-eye://erp/assets/%2e%2e/%2e%2e/secrets.txt",
    "magic-eye://erp/%E0%A4%A",
    "magic-eye://other/index.html",
    "https://erp/index.html"
  ]) assert.throws(() => resolvePackagedAssetPath(buildDirectory, url));
});

test("allows only the configured HTTPS portfolio host for external navigation", () => {
  assert.equal(isAllowedExternalUrl("https://abdelrhman-elmsawy.github.io/"), true);
  assert.equal(isAllowedExternalUrl("http://abdelrhman-elmsawy.github.io/"), false);
  assert.equal(isAllowedExternalUrl("https://github.com/"), false);
  assert.equal(isAllowedExternalUrl("https://abdelrhman-elmsawy.github.io.evil.test/"), false);
  assert.equal(isAllowedExternalUrl("https://user@abdelrhman-elmsawy.github.io/"), false);
  assert.equal(isAllowedExternalUrl("https://abdelrhman-elmsawy.github.io:444/"), false);
});

test("keeps renderer navigation on the expected app origin", () => {
  assert.equal(isAllowedAppNavigation("http://127.0.0.1:3000/sales", true), true);
  assert.equal(isAllowedAppNavigation("http://localhost:3000/sales", true), false);
  assert.equal(isAllowedAppNavigation("http://user@127.0.0.1:3000/sales", true), false);
  assert.equal(isAllowedAppNavigation("https://example.com/", true), false);
  assert.equal(isAllowedAppNavigation("magic-eye://erp/sales", false), true);
  assert.equal(isAllowedAppNavigation("magic-eye://erp.evil.test/sales", false), false);
  assert.equal(isAllowedAppNavigation("magic-eye://user@erp/sales", false), false);
  assert.equal(isAllowedAppNavigation("https://example.com/", false), false);
});
