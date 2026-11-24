"use strict";

function getAllowedClientOrigins(env = process.env) {
  const configured = env.CLIENT_URLS || env.CLIENT_URL || "http://localhost:3000";
  const origins = configured.split(",").map((value) => value.trim()).filter(Boolean);
  const electronOrigin = String(env.ELECTRON_APP_ORIGIN || "").trim();
  if (electronOrigin && !origins.includes(electronOrigin)) origins.push(electronOrigin);
  return origins;
}

module.exports = { getAllowedClientOrigins };
