const router = require("express").Router();
const { apiRateLimit } = require("../middleware/rateLimit");
router.use(apiRateLimit);
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");

const db = require("../db");
const auth = require("../middleware/auth");
const logActivity = require("../utils/logger");
const { normalizeRole } = require("../utils/rolePolicy");
const { required } = require("../utils/validate"); // Import validation middleware

/* =======================================
   CONFIG
======================================= */

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET missing");
}

const JWT_SECRET =
  process.env.JWT_SECRET;

const JWT_EXPIRES =
  process.env.JWT_EXPIRES ||
  "24h";

const BCRYPT_ROUNDS =
  Number(
    process.env.BCRYPT_ROUNDS
  ) || 10;

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure:
    process.env.NODE_ENV ===
    "production",
  sameSite: "strict"
};

/* =======================================
   HELPERS
======================================= */

function clean(v) {
  return String(v || "").trim();
}

function safeUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    branch_id:
      user.branch_id,
    is_active:
      user.is_active,
    last_seen:
      user.last_seen,
    created_at:
      user.created_at
  };
}

function signToken(user, tenant = null) {
  return jwt.sign(
    {
      id: user.id,
      role: user.role,
      username:
        user.username,
      branch_id:
        user.branch_id,
      token_version: Number(user.token_version || 0),
      ...(tenant?.id ? { tenant_id: tenant.id, tenant_slug: tenant.slug } : {})
    },
    JWT_SECRET,
    {
      expiresIn:
        JWT_EXPIRES,
      algorithm: "HS256"
    }
  );
}

function validPassword(p) {
  return (
    p.length >= 8 &&
    /[A-Za-z]/.test(p) &&
    /\d/.test(p)
  );
}

/* =======================================
   LIMITER
======================================= */

const loginLimiter =
  rateLimit({
    windowMs:
      15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message:
        "Too many login attempts"
    }
  });

/* =======================================
   LOGIN
======================================= */

router.post(
  "/login",
  loginLimiter,
  required("username", "password"), // Apply 'required' validation middleware
  async (req, res) => {
    try {
      const username =
        clean(
          req.body.username
        );

      const password =
        typeof req.body.password === "string"
          ? req.body.password
          : String(req.body.password || "");

      // Manual check removed, now handled by middleware

      const matchingUsers = db.query(
        `
        SELECT *
        FROM users
        WHERE LOWER(username)=LOWER(?)
        ORDER BY CASE WHEN username=? THEN 0 ELSE 1 END, id ASC
        LIMIT 2
        `,
        [username, username]
      );

      // Exact-case matching keeps an existing legacy account usable. If a
      // request matches multiple legacy names and none is exact, do not let
      // SQLite's row order choose which account receives the credentials.
      const ambiguousUsername =
        matchingUsers.length > 1 &&
        matchingUsers[0].username !== username;

      if (ambiguousUsername) {
        await bcrypt.compare(
          password,
          "$2a$10$abcdefghijklmnopqrstuuT1Iwu6o8WxM1n4vK4L8LQ5W4n8K"
        );

        logActivity(
          null,
          "LOGIN_FAIL",
          "Ambiguous username",
          req.ip
        );

        return res.status(401).json({
          success: false,
          message: "Invalid credentials"
        });
      }

      const user = matchingUsers[0] || null;

      if (!user) {
        // This bcrypt.compare is a security measure to prevent timing attacks
        // for non-existent users. Keep it.
        await bcrypt.compare(
          password,
          "$2a$10$abcdefghijklmnopqrstuuT1Iwu6o8WxM1n4vK4L8LQ5W4n8K"
        );

        logActivity(
          null,
          "LOGIN_FAIL",
          username,
          req.ip
        );

        return res.status(401).json({
          success: false,
          message:
            "Invalid credentials"
        });
      }

      const ok =
        await bcrypt.compare(
          password,
          user.password
        );

      if (!ok) {
        logActivity(
          user,
          "LOGIN_FAIL",
          "Wrong password",
          req.ip,
          user.branch_id
        );

        return res.status(401).json({
          success: false,
          message:
            "Invalid credentials"
        });
      }

      if (
        Number(
          user.is_active
        ) === 0
      ) {
        logActivity(user, "LOGIN_FAIL", "Account disabled", req.ip, user.branch_id);
        return res.status(403).json({
          success: false,
          message:
            "Account disabled"
        });
      }

      const role = normalizeRole(user.role);
      if (!role) {
        logActivity(
          user,
          "LOGIN_FAIL",
          "Unsupported account role",
          req.ip,
          user.branch_id
        );

        return res.status(403).json({
          success: false,
          message: "Unsupported account role. Contact an administrator"
        });
      }

      const authenticatedUser = { ...user, role };

      db.run(
        `
        UPDATE users
        SET last_seen=CURRENT_TIMESTAMP
        WHERE id=?
        `,
        [user.id]
      );

      const token =
  signToken(authenticatedUser, req.tenant);

/* Save token as HttpOnly Cookie */

res.cookie(
  "token",
  token,
  {
    ...COOKIE_OPTIONS,
    maxAge:
      24 *
      60 *
      60 *
      1000
  }
);

logActivity(
  authenticatedUser,
  "LOGIN",
  "Success",
  req.ip,
  authenticatedUser.branch_id
);

return res.json({
  success: true,
  token,
  user: safeUser(authenticatedUser),
  ...(req.tenant
    ? {
        tenant: {
          id: req.tenant.id,
          slug: req.tenant.slug,
          company_name: req.tenant.company_name,
          currency: req.tenant.currency
        }
      }
    : {}),
  message: "Login successful"
});

} catch (err) {
  console.error(
    "Login error:",
    err
  );

  return res.status(500).json({
    success: false,
    message: "Login failed"
  });
}
  }
);

/* =======================================
   VERIFY
======================================= */

router.get(
  "/verify",
  auth,
  (req, res) =>
    res.json({
      success: true,
      valid: true,
      user: req.user
    })
);

/* =======================================
   ME
======================================= */

router.get(
  "/me",
  auth,
  (req, res, next) => {
    try {
      const user = db.get(
        `
        SELECT
          id,
          username,
          role,
          branch_id,
          is_active,
          last_seen,
          created_at
        FROM users
        WHERE id=?
        LIMIT 1
        `,
        [req.user.id]
      );

      if (!user) {
        return res.status(404).json({
          success: false,
          message:
            "User not found"
        });
      }

      return res.json({
        success: true,
        user,
        ...(req.tenant
          ? {
              tenant: {
                id: req.tenant.id,
                slug: req.tenant.slug,
                company_name: req.tenant.company_name,
                currency: req.tenant.currency
              },
              subscription: req.subscription
                ? {
                    plan_code: req.subscription.plan_code,
                    status: req.subscription.effective_status || req.subscription.status,
                    trial_ends_at: req.subscription.trial_ends_at,
                    current_period_end: req.subscription.current_period_end
                  }
                : null
            }
          : {})
      });
    } catch (err) {
      // Pass the error to the centralized error handling middleware
      return next(err);
    }
  }
);

/* =======================================
   CHANGE PASSWORD
======================================= */

router.post(
  "/change-password",
  auth,
  async (req, res, next) => {
    try {
      const oldPassword =
        typeof req.body.oldPassword === "string"
          ? req.body.oldPassword
          : String(req.body.oldPassword || "");

      const newPassword =
        typeof req.body.newPassword === "string"
          ? req.body.newPassword
          : String(req.body.newPassword || "");

      if (
        !validPassword(
          newPassword
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Password must be at least 8 chars and contain letters + numbers"
        });
      }

      if (
        oldPassword ===
        newPassword
      ) {
        return res.status(400).json({
          success: false,
          message:
            "New password must differ"
        });
      }

      const user = db.get(
        `
        SELECT *
        FROM users
        WHERE id=?
        LIMIT 1
        `,
        [req.user.id]
      );

      if (!user) {
        return res.status(404).json({
          success: false,
          message:
            "User not found"
        });
      }

      const ok =
        await bcrypt.compare(
          oldPassword,
          user.password
        );

      if (!ok) {
        return res.status(401).json({
          success: false,
          message:
            "Old password incorrect"
        });
      }

      const hash =
        await bcrypt.hash(
          newPassword,
          BCRYPT_ROUNDS
        );

      db.run(
        `
        UPDATE users
        SET password=?,
            token_version=COALESCE(token_version, 0) + 1
        WHERE id=?
        `,
        [hash, user.id]
      );

      logActivity(
        user,
        "CHANGE_PASSWORD",
        "Success",
        req.ip,
        user.branch_id
      );

      return res.json({
        success: true,
        message:
          "Password changed successfully"
      });
    } catch (err) {
      // Pass the error to the centralized error handling middleware
      return next(err);
    }
  }
);

/* =======================================
   LOGOUT
======================================= */

router.post(
  "/logout",
  auth,
  (req, res) => {
    // Revoke every active token for this account, including copied tokens.
    db.run(
      "UPDATE users SET token_version=COALESCE(token_version, 0) + 1 WHERE id=?",
      [req.user.id]
    );

    logActivity(
      req.user,
      "LOGOUT",
      "Success",
      req.ip,
      req.user.branch_id
    );

    res.clearCookie(
      "token",
      COOKIE_OPTIONS
    );

    return res.json({
      success: true,
      message:
        "Logged out"
    });
  }
);

module.exports = router;
