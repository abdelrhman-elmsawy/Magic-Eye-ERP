"use strict";

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");

const db = require("../db");
const { seedDefaultAccounts } = require("../migrations/accountingCore");

const router = express.Router();

const statusLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many setup status checks. Please wait and try again."
  }
});

const initLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many setup requests. Please wait and try again."
  }
});

const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS) || 10;
const JWT_EXPIRES = process.env.JWT_EXPIRES || "24h";

const ALLOWED_CURRENCIES = new Set([
  "EGP", "SAR", "AED", "USD", "EUR", "GBP", "KWD", "QAR", "BHD", "OMR", "JOD", "MAD", "TND"
]);

function clean(value) {
  return String(value || "").trim();
}

function validUsername(value) {
  return /^[a-zA-Z0-9_]{3,30}$/.test(value);
}

function validPassword(value) {
  return typeof value === "string" && value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value);
}

function getUserCount() {
  const row = db.get("SELECT COUNT(*) AS total FROM users");
  return Number(row?.total || 0);
}

/* ==========================================
   GET /api/setup/status
========================================== */

router.get("/status", statusLimiter, (req, res) => {
  try {
    const isSaasMode = process.env.SAAS_MODE === "true";
    const needsSetup = !isSaasMode && getUserCount() === 0;
    return res.json({
      success: true,
      needsSetup,
      saasMode: isSaasMode,
      supportedCurrencies: [...ALLOWED_CURRENCIES]
    });
  } catch (err) {
    console.error("Setup status error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to check setup status"
    });
  }
});

/* ==========================================
   POST /api/setup/initialize
   One-time atomic clean-slate onboarding when users count === 0.
========================================== */

router.post("/initialize", initLimiter, async (req, res) => {
  try {
    if (process.env.SAAS_MODE === "true") {
      return res.status(409).json({
        success: false,
        message: "SaaS mode uses self-service workspace signup at /api/saas/signup"
      });
    }

    if (getUserCount() > 0) {
      return res.status(409).json({
        success: false,
        message: "Application is already initialized"
      });
    }

    const companyName = clean(req.body?.companyName);
    const phone = clean(req.body?.phone).slice(0, 40);
    const address = clean(req.body?.address).slice(0, 240);
    const language = req.body?.language === "en" ? "en" : "ar";
    const theme = req.body?.theme === "light" ? "light" : "dark";
    const currencyRaw = clean(req.body?.currency || "EGP").toUpperCase();
    const currency = ALLOWED_CURRENCIES.has(currencyRaw)
      ? currencyRaw
      : (/^[A-Z]{2,8}$/.test(currencyRaw) ? currencyRaw : "EGP");
    const printerWidth = ["58mm", "80mm", "A4"].includes(clean(req.body?.printerWidth))
      ? clean(req.body.printerWidth)
      : "80mm";

    const branchName = clean(req.body?.branchName) || (language === "ar" ? "الفرع الرئيسي" : "Main Branch");
    const rawBranchCode = clean(req.body?.branchCode || "MAIN").toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const branchCode = rawBranchCode.length >= 2 && rawBranchCode.length <= 20 ? rawBranchCode : "MAIN";

    const ownerUsername = clean(req.body?.ownerUsername);
    const ownerPassword = typeof req.body?.ownerPassword === "string" ? req.body.ownerPassword : "";
    const coaMode = req.body?.coaMode === "standard" ? "standard" : "empty";
    const loadDemoData = req.body?.loadDemoData === true;

    if (companyName.length < 2 || companyName.length > 120) {
      return res.status(400).json({
        success: false,
        message: "Company name must be between 2 and 120 characters"
      });
    }
    if (!validUsername(ownerUsername)) {
      return res.status(400).json({
        success: false,
        message: "Owner username must be 3-30 letters, numbers, or underscores"
      });
    }
    if (!validPassword(ownerPassword)) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters and include letters and numbers"
      });
    }

    const passwordHash = await bcrypt.hash(ownerPassword, BCRYPT_ROUNDS);

    const initTx = db.transaction(() => {
      // Re-check inside exclusive transaction to prevent race conditions.
      const existingUsers = Number(db.prepare("SELECT COUNT(*) AS total FROM users").get()?.total || 0);
      if (existingUsers > 0) {
        throw Object.assign(new Error("Application is already initialized"), { status: 409 });
      }

      // Ensure main branch exists with user's chosen name & code.
      const existingBranch = db.prepare("SELECT id FROM branches WHERE is_default = 1 LIMIT 1").get();
      let branchId;
      if (existingBranch) {
        db.prepare("UPDATE branches SET code = ?, name = ?, is_active = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
          .run(branchCode, branchName, existingBranch.id);
        branchId = existingBranch.id;
      } else {
        const branchInsert = db.prepare(
          "INSERT INTO branches (code, name, is_active, is_default) VALUES (?, ?, 1, 1)"
        ).run(branchCode, branchName);
        branchId = Number(branchInsert.lastInsertRowid);
      }

      const ownerInsert = db.prepare(`
        INSERT INTO users (username, password, role, branch_id, is_active, token_version, last_seen)
        VALUES (?, ?, 'owner', ?, 1, 0, CURRENT_TIMESTAMP)
      `).run(ownerUsername, passwordHash, branchId);
      const ownerId = Number(ownerInsert.lastInsertRowid);

      const upsertSetting = db.prepare(`
        INSERT INTO settings (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `);
      const initialSettings = {
        company_name: companyName,
        phone,
        address,
        currency,
        language,
        theme,
        printer_width: printerWidth,
        logo: "",
        setup_completed: "1",
        coa_mode: coaMode,
        demo_seeded: loadDemoData ? "1" : "0"
      };
      for (const [k, v] of Object.entries(initialSettings)) {
        upsertSetting.run(k, String(v));
      }

      let seededAccounts = 0;
      if (coaMode === "standard") {
        seededAccounts = seedDefaultAccounts(db.raw, currency);
      }

      if (loadDemoData) {
        const sampleProducts = language === "ar"
          ? [
              ["منتج تجريبي 1", "DEMO-1001", "عام", 150, 100, 25, 5],
              ["منتج تجريبي 2", "DEMO-1002", "عام", 320, 220, 12, 3],
              ["منتج تجريبي 3", "DEMO-1003", "إكسسوارات", 85, 50, 40, 10]
            ]
          : [
              ["Sample Product 1", "DEMO-1001", "General", 150, 100, 25, 5],
              ["Sample Product 2", "DEMO-1002", "General", 320, 220, 12, 3],
              ["Sample Product 3", "DEMO-1003", "Accessories", 85, 50, 40, 10]
            ];
        const insertProd = db.prepare(`
          INSERT INTO products (name, barcode, category, price, cost_price, quantity, min_quantity, branch_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const p of sampleProducts) {
          insertProd.run(...p, branchId);
        }
        db.prepare("INSERT INTO customers (name, phone, address, branch_id) VALUES (?, ?, ?, ?)")
          .run(language === "ar" ? "عميل تجريبي" : "Sample Customer", "01000000000", address || "", branchId);
        db.prepare("INSERT INTO suppliers (name, phone, company, address, branch_id) VALUES (?, ?, ?, ?, ?)")
          .run(
            language === "ar" ? "مورد تجريبي" : "Sample Supplier",
            "01100000000",
            language === "ar" ? "شركة توريد تجريبية" : "Demo Supply Co.",
            address || "",
            branchId
          );
      }

      db.prepare(`
        INSERT INTO logs (user_id, username, action, details, ip_address, branch_id)
        VALUES (?, ?, 'FIRST_RUN_SETUP', ?, ?, ?)
      `).run(
        ownerId,
        ownerUsername,
        `Company=${companyName}; Currency=${currency}; COA=${coaMode}; Demo=${loadDemoData}`,
        req.ip || null,
        branchId
      );

      const user = db.prepare(
        "SELECT id, username, role, branch_id, is_active, token_version, last_seen, created_at FROM users WHERE id = ?"
      ).get(ownerId);

      return { user, branchId, seededAccounts, settings: initialSettings };
    });

    const initialized = initTx.immediate();

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error("JWT_SECRET missing");
    }

    const token = jwt.sign(
      {
        id: initialized.user.id,
        role: initialized.user.role,
        username: initialized.user.username,
        branch_id: initialized.user.branch_id,
        token_version: Number(initialized.user.token_version || 0)
      },
      secret,
      { expiresIn: JWT_EXPIRES, algorithm: "HS256" }
    );

    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 24 * 60 * 60 * 1000
    });

    return res.status(201).json({
      success: true,
      token,
      user: {
        id: initialized.user.id,
        username: initialized.user.username,
        role: initialized.user.role,
        branch_id: initialized.user.branch_id,
        is_active: initialized.user.is_active,
        last_seen: initialized.user.last_seen,
        created_at: initialized.user.created_at
      },
      settings: initialized.settings,
      seededAccounts: initialized.seededAccounts,
      message: "Workspace initialized successfully"
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("Setup initialize error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to initialize workspace"
    });
  }
});

module.exports = router;
