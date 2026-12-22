"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const MAGIC_HEADER = Buffer.from("MEBK2", "ascii");
const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 };

function deriveKey(passphrase, salt) {
  if (typeof passphrase !== "string" || passphrase.length < 16) {
    throw new Error("BACKUP_ENCRYPTION_KEY must be at least 16 characters long");
  }
  return crypto.scryptSync(passphrase, salt, KEY_LENGTH, SCRYPT_OPTIONS);
}

/**
 * Encrypt a SQLite backup file using AES-256-GCM with an scrypt-derived key.
 * Binary layout: MAGIC(5) | SALT(16) | IV(12) | AUTH_TAG(16) | CIPHERTEXT(...)
 */
function encryptBackupFile(sourcePath, destPath, passphrase) {
  const salt = crypto.randomBytes(SALT_LENGTH);
  const key = deriveKey(passphrase, salt);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = fs.readFileSync(sourcePath);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const payload = Buffer.concat([MAGIC_HEADER, salt, iv, tag, ciphertext]);
  fs.writeFileSync(destPath, payload);
  return destPath;
}

/**
 * Decrypt an AES-256-GCM backup file produced by encryptBackupFile.
 */
function decryptBackupFile(sourcePath, destPath, passphrase) {
  const payload = fs.readFileSync(sourcePath);
  const minLength = MAGIC_HEADER.length + SALT_LENGTH + IV_LENGTH + TAG_LENGTH;
  if (payload.length < minLength || !payload.subarray(0, MAGIC_HEADER.length).equals(MAGIC_HEADER)) {
    throw new Error("Invalid encrypted backup format");
  }

  let offset = MAGIC_HEADER.length;
  const salt = payload.subarray(offset, offset + SALT_LENGTH);
  offset += SALT_LENGTH;
  const iv = payload.subarray(offset, offset + IV_LENGTH);
  offset += IV_LENGTH;
  const tag = payload.subarray(offset, offset + TAG_LENGTH);
  offset += TAG_LENGTH;
  const ciphertext = payload.subarray(offset);

  const key = deriveKey(passphrase, salt);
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
