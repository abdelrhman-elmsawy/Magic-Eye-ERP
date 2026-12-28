"use strict";

const crypto = require("crypto");

/**
 * Offline Ed25519 Desktop License Lease Verifier.
 * Runs locally inside Electron without needing an active internet connection.
 */
function verifyLicenseLease(token, { publicKeyPem, machineId = null, nowMs = Date.now() } = {}) {
  if (typeof token !== "string" || !publicKeyPem) {
    return { valid: false, status: "invalid", reason: "Missing license token or public key" };
  }

  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== "ME1") {
    return { valid: false, status: "invalid", reason: "Malformed license token format" };
  }

  const [, payloadB64, sigB64] = parts;
  let signatureOk = false;
  try {
    signatureOk = crypto.verify(
      null,
      Buffer.from(`ME1.${payloadB64}`, "utf8"),
      publicKeyPem,
      Buffer.from(sigB64, "base64url")
    );
  } catch {
    return { valid: false, status: "invalid", reason: "Signature verification error" };
  }

  if (!signatureOk) {
    return { valid: false, status: "invalid", reason: "Invalid cryptographic signature" };
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return { valid: false, status: "invalid", reason: "Corrupted license payload" };
  }

  if (machineId && payload.machineId && payload.machineId !== machineId) {
    return {
      valid: false,
      status: "machine_mismatch",
      reason: "License is bound to a different desktop workstation",
      payload
    };
  }

  const expiresMs = Date.parse(payload.expiresAt);
  const graceMs = Date.parse(payload.graceUntil || payload.expiresAt);
  if (!Number.isFinite(expiresMs)) {
    return { valid: false, status: "invalid", reason: "Missing expiry timestamp" };
  }

  if (nowMs <= expiresMs) {
    return {
      valid: true,
      readOnly: false,
      status: "valid",
      daysRemaining: Math.max(0, Math.ceil((expiresMs - nowMs) / 86400000)),
      payload
    };
  }

  if (Number.isFinite(graceMs) && nowMs <= graceMs) {
    return {
      valid: true,
      readOnly: false,
      status: "grace_period",
      daysRemaining: 0,
      graceDaysRemaining: Math.max(0, Math.ceil((graceMs - nowMs) / 86400000)),
      payload
    };
  }

  // Expired past grace period: gracefully enter read-only mode so customer data is never locked.
  return {
    valid: false,
    readOnly: true,
    status: "expired_read_only",
    daysRemaining: 0,
    payload
  };
}

module.exports = { verifyLicenseLease };
