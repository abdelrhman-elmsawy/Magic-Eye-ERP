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


test("sidebar footer and splash screen display the shared application version", () => {
  const sidebar = readSource("src/components/Sidebar.js");
  const splash = readSource("src/components/SplashScreen.js");

  for (const [label, source] of [["sidebar", sidebar], ["splash screen", splash]]) {
    assert.match(source, /import \{ APP_VERSION \} from ["']\.\.\/utils\/appVersion["'];/, `${label} must import the shared app version`);
    assert.match(source, /APP_VERSION/, `${label} must render the shared app version`);
    assert.doesNotMatch(source, /5\.0\.8/, `${label} must not contain the obsolete version literal`);
  }
});

test("thermal receipt printing lets the printer driver choose a supported page size", () => {
  const source = readSource("src/components/ThermalInvoice.js");

  assert.match(source, /\["58mm", "80mm"\]\.includes\(configuredPrinterWidth\)/);
  assert.match(source, /settings\.printerWidth\s*\|\|\s*settings\.printer_width/);
  assert.match(source, /@page\s*\{\s*size:\s*auto;/);
  assert.doesNotMatch(source, /size:\s*\$\{width\}\s+auto/);
  assert.match(source, /#thermal-print[\s\S]*?max-width:\s*100%/);
});
