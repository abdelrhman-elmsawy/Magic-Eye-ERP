"use strict";

const rateLimit = require("express-rate-limit");

const NODE_ENV = process.env.NODE_ENV || "development";
const DEFAULT_MAX =
  NODE_ENV === "production"
    ? Number(process.env.RATE_LIMIT_MAX) || 1500
    : 999999;

const apiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: DEFAULT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests"
  },
  skip: (req) => req.method === "OPTIONS"
});

const uploadsRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: DEFAULT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests"
  },
  skip: (req) => req.method === "OPTIONS"
});

module.exports = {
  apiRateLimit,
  uploadsRateLimit
};
