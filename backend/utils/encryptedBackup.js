"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const MAGIC_HEADER = Buffer.from("MEBK1", "ascii");
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function deriveKey(passphrase) {
  if (typeof passphrase !== "string" || passphrase.length < 16) {
    throw new Error("BACKUP_ENCRYPTION_KEY must be at least 16 characters long");
  }
  return crypto.createHash("sha256").update(passphrase, "utf8").digest();
}

/**
 * Encrypt a SQLite backup file using AES-256-GCM into `<destPath>`.
 * Binary layout: MAGIC(5) | IV(12) | AUTH_TAG(16) | CIPHERTEXT(...)
 */
function encryptBackupFile(sourcePath, destPath, passphrase) {
  const key = deriveKey(passphrase);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = fs.readFileSync(sourcePath);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const payload = Buffer.concat([MAGIC_HEADER, iv, tag, ciphertext]);
  fs.writeFileSync(destPath, payload);
  return destPath;
}

/**
 * Decrypt an AES-256-GCM backup file produced by encryptBackupFile.
 */
function decryptBackupFile(sourcePath, destPath, passphrase) {
  const key = deriveKey(passphrase);
  const payload = fs.readFileSync(sourcePath);
  const minLength = MAGIC_HEADER.length + IV_LENGTH + TAG_LENGTH;
  if (payload.length < minLength || !payload.subarray(0, MAGIC_HEADER.length).equals(MAGIC_HEADER)) {
    throw new Error("Invalid encrypted backup format");
  }

  let offset = MAGIC_HEADER.length;
  const iv = payload.subarray(offset, offset + IV_LENGTH);
  offset += IV_LENGTH;
  const tag = payload.subarray(offset, offset + TAG_LENGTH);
  offset += TAG_LENGTH;
  const ciphertext = payload.subarray(offset);

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, plaintext);
  return destPath;
}

module.exports = {
  encryptBackupFile,
  decryptBackupFile
};
