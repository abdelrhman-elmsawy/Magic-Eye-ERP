"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { encryptBackupFile, decryptBackupFile } = require("../utils/encryptedBackup");

test("encryptBackupFile and decryptBackupFile round-trip binary data with AES-256-GCM", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-enc-backup-"));
  try {
    const src = path.join(dir, "sample.db");
    const enc = path.join(dir, "sample.db.enc");
    const dec = path.join(dir, "restored.db");
    const key = "unit-test-backup-encryption-key-32b";
    const original = Buffer.from("SQLite format 3\0test-payload-12345");

    fs.writeFileSync(src, original);
    encryptBackupFile(src, enc, key);

    const encryptedBytes = fs.readFileSync(enc);
    assert.ok(encryptedBytes.subarray(0, 5).equals(Buffer.from("MEBK1", "ascii")));
    assert.equal(encryptedBytes.includes(Buffer.from("test-payload-12345")), false);

    decryptBackupFile(enc, dec, key);
    assert.deepEqual(fs.readFileSync(dec), original);

    assert.throws(() => decryptBackupFile(enc, path.join(dir, "bad.db"), "wrong-backup-encryption-key-32b"));
    assert.throws(() => encryptBackupFile(src, path.join(dir, "short.enc"), "too-short"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
