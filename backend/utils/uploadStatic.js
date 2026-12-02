"use strict";

const express = require("express");
const fs = require("fs");
const path = require("path");

/**
 * Keep the legacy /uploads URL contract while making its filesystem boundary
 * explicit. Files remain public until actual installation data has been
 * reviewed; hidden files, directory indexes, cache persistence, and symlinks
 * that resolve outside the configured uploads root are not exposed.
 */
function createUploadStaticMiddleware(uploadDirectory) {
  if (typeof uploadDirectory !== "string" || uploadDirectory.trim() === "") {
    throw new TypeError("A valid uploads directory is required");
  }

  const root = path.resolve(uploadDirectory);
  const staticMiddleware = express.static(root, {
    dotfiles: "ignore",
    fallthrough: true,
    index: false,
    redirect: false,
    setHeaders(response) {
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Cache-Control", "no-store");
    }
  });

  return function uploadStaticBoundary(req, res, next) {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return next();
    }

    let decodedPath = req.path || "/";
    try {
      // Decode repeatedly so double-encoded separators and dot segments are
      // checked before serve-static performs its own URL decoding.
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const nextPath = decodeURIComponent(decodedPath);
        if (nextPath === decodedPath) break;
        decodedPath = nextPath;
        if (attempt === 7) return res.status(404).end();
      }
    } catch {
      return res.status(400).end();
    }

    if (decodedPath.includes("\0")) {
      return res.status(404).end();
    }

    const segments = decodedPath
      .split(/[\\/]+/)
      .filter((segment) => segment && segment !== ".");

    if (segments.some((segment) => segment === "..")) {
      return res.status(404).end();
    }

    const candidate = path.resolve(root, ...segments);
    const relative = path.relative(root, candidate);
    if (
      relative === ".." ||
      relative.startsWith(".." + path.sep) ||
      path.isAbsolute(relative)
    ) {
      return res.status(404).end();
    }

    // express.static protects lexical paths but follows filesystem symlinks.
    // Reject every symlink component so a legacy file link cannot escape the
    // uploads directory into databases, secrets, logs, or other userData files.
    let cursor = root;
    for (const segment of relative.split(path.sep).filter(Boolean)) {
      cursor = path.join(cursor, segment);
      try {
        if (fs.lstatSync(cursor).isSymbolicLink()) {
          return res.status(404).end();
        }
      } catch (error) {
        if (error.code === "ENOENT" || error.code === "ENOTDIR") {
          return next();
        }
        return next(error);
      }
    }

    return staticMiddleware(req, res, next);
  };
}

module.exports = { createUploadStaticMiddleware };
