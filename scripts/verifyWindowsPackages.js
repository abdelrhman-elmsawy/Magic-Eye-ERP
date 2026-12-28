"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const archive = path.join(dist, "win-unpacked", "resources", "app.asar");
const installer = path.join(dist, "Magic-Eye-ERP-Setup.exe");
const portable = path.join(dist, "Magic-Eye-ERP-Portable.exe");
const manifestPath = path.join(dist, "release-manifest.json");

const packageJson = JSON.parse(
  fs.readFileSync(path.join(root, "package.json"), "utf8")
);

function fail(message) {
  throw new Error("[Windows package verification] " + message);
}

function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function requireNonEmptyFile(filePath, minimumBytes = 128 * 1024) {
  if (!fs.existsSync(filePath)) fail("Missing package: " + path.relative(root, filePath));
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size < minimumBytes) {
    fail("Package is empty or unexpectedly small: " + path.relative(root, filePath));
  }
  return {
    name: path.basename(filePath),
    bytes: stat.size,
    sha256: sha256File(filePath)
  };
}

function walkFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walkFiles(fullPath));
    else if (entry.isFile()) files.push(fullPath);
  }
  return files;
}

function normalizeArchivePath(value) {
  const rawPath = String(value)
    .replaceAll(String.fromCharCode(92), "/")
    .replace(String.fromCharCode(0xfeff), "")
    .trim();
  const parts = rawPath.split("/").filter((part) => part && part !== ".");
  return "/" + parts.join("/").toLowerCase();
}
function isForbiddenPath(value) {
  const parts = normalizeArchivePath(value).split("/").filter(Boolean);
  if (parts.some((part) =>
    part === ".env" ||
    part === "jwt-secret" ||
    part === "database" ||
    part === "database-seed.db" ||
    /^database.*\.db(?:\.enc)?$/i.test(part) ||
    /\.db\.enc$/i.test(part)
  )) return true;

  for (let index = 0; index < parts.length - 1; index += 1) {
    if (parts[index] === "backend" &&
      ["backups", "logs", "uploads", "node_modules", "saas-data"].includes(parts[index + 1])) return true;
    if (parts[index] === "node_modules" && parts[index + 1] === ".cache") return true;
  }

  if (
    parts.length === 2 &&
    parts[0] === "backend" &&
    ["debug-login.js", "reset-admin.js", "seed.js", "import-all.js"].includes(parts[1])
  ) {
    return true;
  }
  return false;
}

function readArchiveEntries() {
  if (!fs.existsSync(archive)) fail("Missing packaged app.asar: " + path.relative(root, archive));
  const asarPackageRoot = path.resolve(
    path.dirname(require.resolve("@electron/asar")),
    ".."
  );
  const asarCli = ["bin/asar.mjs", "bin/asar.js"]
    .map((relativePath) => path.join(asarPackageRoot, relativePath))
    .find((candidate) => fs.existsSync(candidate));
  if (!asarCli) fail("The pinned @electron/asar CLI was not found");

  let output;
  try {
    output = execFileSync(process.execPath, [asarCli, "list", archive], {
      cwd: root,
      encoding: "utf8",
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"]
    });
  } catch (error) {
    fail("Could not inspect app.asar: " + (error.stderr || error.message));
  }
  return output.split(/\r?\n/).map(normalizeArchivePath).filter(Boolean);
}

function verifyArchive(entries) {
  const required = [
    "/electron.js",
    "/backend/server.js",
    "/backend/db.js",
    "/backend/migrations/businessactivities.js",
    "/backend/migrations/inventorymovements.js",
    "/backend/migrations/stocktakes.js",
    "/backend/migrations/stocktakeapprovals.js",
    "/backend/migrations/accountingcore.js",
    "/backend/migrations/treasurycore.js",
    "/backend/migrations/warehouseinventory.js",
    "/backend/migrations/commercialdocuments.js",
    "/backend/migrations/financialsubledgers.js",
    "/backend/migrations/assetschecksexpenses.js",
    "/backend/migrations/manufacturingcore.js",
    "/backend/routes/stocktakeroutes.js",
    "/backend/routes/accountingroutes.js",
    "/backend/routes/treasuryroutes.js",
    "/backend/routes/warehouseroutes.js",
    "/backend/routes/commercialdocumentroutes.js",
    "/backend/routes/subledgerroutes.js",
    "/backend/routes/financeopsroutes.js",
    "/backend/routes/manufacturingroutes.js",
    "/backend/utils/stockmovement.js",
    "/backend/routes/authroutes.js",
    "/backend/routes/setuproutes.js",
    "/backend/routes/saasroutes.js",
    "/backend/saas/tenantcontext.js",
    "/backend/saas/controlplanedb.js",
    "/backend/saas/tenantdbmanager.js",
    "/desktop/firstrunsetup.js",
    "/desktop/licenseverifier.js",
    "/build/index.html",
    "/shared/rolepolicy.json"
  ];

  for (const expected of required) {
    if (!entries.includes(expected)) fail("Required app.asar entry is missing: " + expected);
  }

  const forbidden = entries.filter(isForbiddenPath);
  if (forbidden.length) {
    fail("Local data or secret-like content is packaged: " + forbidden.slice(0, 20).join(", "));
  }
}

function verifyUnpackedFiles() {
  const unpacked = path.join(dist, "win-unpacked", "resources", "app.asar.unpacked");
  const badFiles = walkFiles(unpacked).filter((filePath) =>
    isForbiddenPath("/" + path.relative(unpacked, filePath).replace(/\\/g, "/"))
  );
  if (badFiles.length) {
    fail("Forbidden local data found in app.asar.unpacked: " +
      badFiles.map(filePath => path.relative(root, filePath)).slice(0, 20).join(", "));
  }
}

function main() {
  const buildFiles = packageJson.build?.files || [];
  if (!buildFiles.includes("!backend/database*")) {
    fail("Electron build configuration must exclude backend/database*");
  }

  const packages = [
    requireNonEmptyFile(installer),
    requireNonEmptyFile(portable)
  ];

  const archiveEntries = readArchiveEntries();
  verifyArchive(archiveEntries);
  verifyUnpackedFiles();

  const manifest = {
    product: packageJson.build?.productName || packageJson.name,
    version: packageJson.version,
    commit: process.env.GITHUB_SHA || null,
    verifiedAt: new Date().toISOString(),
    packages,
    archive: {
      path: "dist/win-unpacked/resources/app.asar",
      entries: archiveEntries.length,
      requiredEntries: [
        "/electron.js",
        "/backend/server.js",
        "/backend/db.js",
        "/backend/migrations/businessactivities.js",
        "/backend/migrations/inventorymovements.js",
        "/backend/migrations/stocktakes.js",
        "/backend/migrations/stocktakeapprovals.js",
        "/backend/migrations/accountingcore.js",
        "/backend/migrations/treasurycore.js",
        "/backend/migrations/warehouseinventory.js",
        "/backend/migrations/commercialdocuments.js",
        "/backend/migrations/financialsubledgers.js",
        "/backend/migrations/assetschecksexpenses.js",
        "/backend/migrations/manufacturingcore.js",
        "/backend/routes/stocktakeroutes.js",
        "/backend/routes/accountingroutes.js",
        "/backend/routes/treasuryroutes.js",
        "/backend/routes/warehouseroutes.js",
        "/backend/routes/commercialdocumentroutes.js",
        "/backend/routes/subledgerroutes.js",
        "/backend/routes/financeopsroutes.js",
        "/backend/routes/manufacturingroutes.js",
        "/backend/utils/stockmovement.js",
        "/backend/routes/authroutes.js",
        "/backend/routes/setuproutes.js",
        "/backend/routes/saasroutes.js",
        "/backend/saas/tenantcontext.js",
        "/backend/saas/controlplanedb.js",
        "/backend/saas/tenantdbmanager.js",
        "/desktop/firstrunsetup.js",
        "/desktop/licenseverifier.js",
        "/build/index.html",
        "/shared/rolepolicy.json"
      ]
    }
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  process.stdout.write(JSON.stringify(manifest, null, 2) + "\n");
}

module.exports = { normalizeArchivePath };

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.stack || error.message || String(error));
    process.exitCode = 1;
  }
}
