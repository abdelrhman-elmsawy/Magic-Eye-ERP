const path = require("path");

const ALLOWED_EXTERNAL_HOSTS = new Set(["abdelrhman-elmsawy.github.io"]);

function resolvePackagedAssetPath(buildDirectory, requestUrl) {
  const root = path.resolve(buildDirectory);
  const rawMatch = String(requestUrl).match(/^magic-eye:\/\/[^/?#]*(\/[^?#]*)?/i);
  if (!rawMatch) throw new Error("Malformed asset URL");

  let rawDecodedPath;
  try {
    rawDecodedPath = decodeURIComponent(rawMatch[1] || "/");
  } catch {
    throw new Error("Malformed asset path encoding");
  }

  if (rawDecodedPath.includes("\\") || rawDecodedPath.includes("\0")) {
    throw new Error("Invalid asset path");
  }

  const segments = rawDecodedPath.split("/").filter(Boolean);
  if (segments.some((segment) =>
    segment === "." ||
    segment === ".." ||
    /[<>:"|?*]/.test(segment) ||
    Array.from(segment).some((character) => character.charCodeAt(0) < 32)
  )) {
    throw new Error("Asset path traversal rejected");
  }

  let parsed;
  try {
    parsed = new URL(requestUrl);
  } catch {
    throw new Error("Malformed asset URL");
  }
  if (parsed.protocol !== "magic-eye:" || parsed.hostname !== "erp" || parsed.username || parsed.password || parsed.port) {
    throw new Error("Unexpected asset origin");
  }

  const resolvedPath = path.resolve(root, segments.length ? path.join(...segments) : "index.html");
  const relative = path.relative(root, resolvedPath);
  if (relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative)) {
    throw new Error("Asset path escapes build directory");
  }
  return resolvedPath;
}

function isAllowedAppNavigation(value, isDev) {
  try {
    const target = new URL(value);
    if (isDev) return target.origin === "http://127.0.0.1:3000" && !target.username && !target.password;
    return target.protocol === "magic-eye:" && target.hostname === "erp" && !target.username && !target.password && !target.port;
  } catch {
    return false;
  }
}

function isAllowedExternalUrl(value) {
  try {
    const target = new URL(value);
    return target.protocol === "https:" &&
      ALLOWED_EXTERNAL_HOSTS.has(target.hostname.toLowerCase()) &&
      !target.username && !target.password &&
      (!target.port || target.port === "443");
  } catch {
    return false;
  }
}

module.exports = { resolvePackagedAssetPath, isAllowedAppNavigation, isAllowedExternalUrl };
