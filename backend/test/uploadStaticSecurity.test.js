"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const express = require("express");
const { createUploadStaticMiddleware } = require("../utils/uploadStatic");

function request(port, requestPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: "127.0.0.1",
      port,
      path: requestPath,
      method: "GET"
    }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString("utf8")
      }));
    });
    req.on("error", reject);
    req.end();
  });
}

test("legacy uploads stay inside their root and deny hidden, index, and missing files", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-upload-static-"));
  const uploads = path.join(root, "uploads");
  const outsideSecret = path.join(root, "secret.txt");
  const app = express();
  let server;

  try {
    fs.mkdirSync(uploads, { recursive: true });
    fs.writeFileSync(path.join(uploads, "logo.txt"), "PUBLIC_LEGACY_ASSET");
    fs.writeFileSync(path.join(uploads, ".env"), "HIDDEN_SECRET");
    fs.writeFileSync(path.join(uploads, "index.html"), "DIRECTORY_INDEX");
    fs.writeFileSync(outsideSecret, "OUTSIDE_SECRET");
    const outsideDirectory = path.join(root, "outside-directory");
    fs.mkdirSync(outsideDirectory);
    fs.writeFileSync(path.join(outsideDirectory, "private.txt"), "PRIVATE_OUTSIDE_FILE");
    let symlinkCreated = false;
    if (process.platform !== "win32") {
      fs.symlinkSync(outsideSecret, path.join(uploads, "outside-link.txt"));
      fs.symlinkSync(outsideDirectory, path.join(uploads, "outside-directory-link"), "dir");
      symlinkCreated = true;
    }

    app.use("/uploads", createUploadStaticMiddleware(uploads));
    app.use((req, res) => res.status(404).send("Not found"));

    await new Promise((resolve, reject) => {
      server = app.listen(0, "127.0.0.1", resolve);
      server.once("error", reject);
    });
    const port = server.address().port;

    const asset = await request(port, "/uploads/logo.txt");
    assert.equal(asset.status, 200);
    assert.equal(asset.body, "PUBLIC_LEGACY_ASSET");
    assert.equal(asset.headers["x-content-type-options"], "nosniff");
    assert.equal(asset.headers["cache-control"], "no-store");

    const hidden = await request(port, "/uploads/.env");
    assert.equal(hidden.status, 404);
    assert.notEqual(hidden.body, "HIDDEN_SECRET");

    const missing = await request(port, "/uploads/missing.txt");
    assert.equal(missing.status, 404);

    const directoryIndex = await request(port, "/uploads/");
    assert.equal(directoryIndex.status, 404);

    if (symlinkCreated) {
      const fileSymlink = await request(port, "/uploads/outside-link.txt");
      assert.equal(fileSymlink.status, 404);
      assert.notEqual(fileSymlink.body, "OUTSIDE_SECRET");

      const directorySymlink = await request(port, "/uploads/outside-directory-link/private.txt");
      assert.equal(directorySymlink.status, 404);
      assert.notEqual(directorySymlink.body, "PRIVATE_OUTSIDE_FILE");
    }

    for (const traversalPath of [
      "/uploads/%2e%2e/secret.txt",
      "/uploads/%2e%2e%2fsecret.txt",
      "/uploads/%2e%2e%5csecret.txt",
      "/uploads/%252e%252e%252fsecret.txt"
    ]) {
      const traversal = await request(port, traversalPath);
      assert.notEqual(traversal.status, 200, traversalPath);
      assert.notEqual(traversal.body, "OUTSIDE_SECRET", traversalPath);
    }
  } finally {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  }
});
