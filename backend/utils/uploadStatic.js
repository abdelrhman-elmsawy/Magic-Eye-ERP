"use strict";

const express = require("express");
const path = require("path");

/**
 * Keep the legacy /uploads URL contract while making its filesystem boundary
 * explicit. Files remain public until actual installation data has been
 * reviewed; hidden files, directory indexes, and cache persistence are blocked.
 */
function createUploadStaticMiddleware(uploadDirectory) {
  if (typeof uploadDirectory !== "string" || uploadDirectory.trim() === "") {
    throw new TypeError("A valid uploads directory is required");
  }

  return express.static(path.resolve(uploadDirectory), {
    dotfiles: "ignore",
    fallthrough: true,
    index: false,
    redirect: false,
    setHeaders(response) {
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Cache-Control", "no-store");
    }
  });
}

module.exports = { createUploadStaticMiddleware };
