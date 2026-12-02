"use strict";

const cors = require("cors");

/**
 * Allow requests without an Origin header for local desktop/CLI clients, but
 * reject every browser Origin that is not in the configured allowlist.
 */
function createClientCorsMiddleware(origins) {
  const allowedOrigins = new Set(
    (Array.isArray(origins) ? origins : [])
      .filter((origin) => typeof origin === "string" && origin.length > 0)
  );

  return cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(new Error("CORS blocked"));
    },
    credentials: true
  });
}

module.exports = { createClientCorsMiddleware };
