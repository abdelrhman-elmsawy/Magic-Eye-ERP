const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const repositoryRoot = path.resolve(__dirname, "../..");

function readSource(relativePath) {
  return fs.readFileSync(path.join(repositoryRoot, relativePath), "utf8");
}

test("shared UI version is sourced from the root package.json", () => {
  const source = readSource("src/utils/appVersion.js");

  assert.match(source, /import packageJson from ["']\.\.\/\.\.\/package\.json["'];/);
  assert.match(source, /export const APP_VERSION = packageJson\.version;/);
  assert.doesNotMatch(source, /["']\d+\.\d+\.\d+["']/);
});

test("login screen displays the shared application version", () => {
  const source = readSource("src/pages/LoginPage.js");

  assert.match(source, /import \{ APP_VERSION \} from ["']\.\.\/utils\/appVersion["'];/);
  assert.match(source, /Magic Eye ERP v\{APP_VERSION\} Premium/);
  assert.doesNotMatch(source, /Magic Eye ERP v?\d+\.\d+\.\d+/);
});

test("About screen displays the shared application version", () => {
  const source = readSource("src/components/SettingsPage.js");

  assert.match(source, /import \{ APP_VERSION \} from ["']\.\.\/utils\/appVersion["'];/);
  assert.match(source, /Magic Eye ERP <span[^>]*>\{APP_VERSION\}<\/span>/);
  assert.doesNotMatch(source, /Magic Eye ERP v?\d+\.\d+\.\d+/);
});
