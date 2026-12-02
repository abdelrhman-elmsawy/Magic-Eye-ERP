"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeArchivePath } = require("../../scripts/verifyWindowsPackages");

test("normalizes Windows ASAR paths with single or repeated backslashes", () => {
  assert.equal(normalizeArchivePath("\\electron.js"), "/electron.js");
  assert.equal(normalizeArchivePath("\\backend\\server.js"), "/backend/server.js");
  assert.equal(normalizeArchivePath("backend\\\\routes\\\\authRoutes.js"), "/backend/routes/authroutes.js");
  assert.equal(normalizeArchivePath("/desktop/firstRunSetup.js"), "/desktop/firstrunsetup.js");
});

test("trims ASAR list output and removes a leading UTF-8 BOM", () => {
  assert.equal(normalizeArchivePath("\uFEFF  \\build\\index.html  "), "/build/index.html");
});
