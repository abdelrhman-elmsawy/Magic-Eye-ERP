const jwt = require("jsonwebtoken");
const db = require("../db");

/* ==========================================
   CONFIG
========================================== */

const JWT_SECRET =
  process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error(
    "JWT_SECRET is required"
  );
}

const VALID_ROLES = [
  "admin",
  "owner",
  "superadmin",
  "manager",
  "staff"
];

const LAST_SEEN_INTERVAL =
  5 * 60 * 1000;

/* ==========================================
   HELPERS
========================================== */

function getToken(req) {
  const header =
    req.headers.authorization || "";

  /* Authorization Header */

  if (
    header
      .toLowerCase()
      .startsWith(
        "bearer "
      )
  ) {
    return header
      .slice(7)
      .trim();
  }

  /* HttpOnly Cookie */

  if (req.cookies?.token) {
    return req.cookies.token;
  }

  return null;
}

function unauthorized(
  res,
  message = "Unauthorized"
) {
  return res.status(401).json({
    success: false,
    message
  });
}

function normalizeRole(
  role
) {
  const value =
    String(
      role || "staff"
    )
      .trim()
      .toLowerCase();

  return VALID_ROLES.includes(
    value
  )
    ? value
    : "staff";
}

async function updateLastSeen(
  user
) {
  try {

    const lastSeen =
      user.last_seen
        ? new Date(
            user.last_seen
          ).getTime()
        : 0;

    const now =
      Date.now();

    if (
      now -
        lastSeen >
      LAST_SEEN_INTERVAL
    ) {

      db.run(
        `
        UPDATE users
        SET last_seen =
        CURRENT_TIMESTAMP
        WHERE id = ?
        `,
        [user.id]
      );

    }

  } catch (err) {

    console.error(
      "Last seen update failed:",
      err.message
    );

  }
}

/* ==========================================
   MAIN AUTH
========================================== */

module.exports = function (
  req,
  res,
  next
) {

  try {

    const token =
      getToken(req);

    if (!token) {

      return unauthorized(
        res,
        "Token required"
      );

    }

    const decoded =
      jwt.verify(
        token,
        JWT_SECRET,
        { algorithms: ["HS256"] }
      );

    if (!Number.isFinite(decoded.exp) || !Number.isFinite(decoded.iat)) {
      return unauthorized(res, "Invalid token");
    }

    const userId =
      decoded.id ||
      decoded.userId;

    if (!userId) {

      return unauthorized(
        res,
        "Invalid token"
      );

    }

    const user = db.get(
      `
      SELECT
        id,
        username,
        role,
        branch_id,
        is_active,
        token_version,
        last_seen,
        created_at
      FROM users
      WHERE id=?
      LIMIT 1
      `,
      [userId]
    );

    if (!user) {

      return unauthorized(
        res,
        "User not found"
      );

    }

    // Tokens issued before session versioning are intentionally invalidated.
    if (
      !Number.isInteger(decoded.token_version) ||
      decoded.token_version !== Number(user.token_version || 0)
    ) {
      res.clearCookie("token");
      return unauthorized(res, "Session revoked. Please sign in again");
    }

    if (
      Number(
        user.is_active
      ) === 0
    ) {

      return res
        .status(403)
        .json({
          success:false,
          message:
          "Account disabled"
        });

    }

    const role =
      normalizeRole(
        user.role
      );

    req.user = {

      id:
        user.id,

      username:
        user.username,

      role,

      branch_id:
        user.branch_id,

      last_seen:
        user.last_seen,

      created_at:
        user.created_at

    };

    req.token =
      token;

    req.userId =
      user.id;

    req.userRole =
      role;

    req.isAdmin = [
      "admin",
      "owner",
      "superadmin"
    ].includes(
      role
    );

    req.isManager =
      role ===
      "manager";

    req.isStaff =
      role ===
      "staff";

    /* update activity */

    updateLastSeen(
      user
    );

    return next();

  }

  catch (err) {

    if (
      err.name ===
      "TokenExpiredError"
    ) {

      res.clearCookie(
        "token"
      );

      return unauthorized(
        res,
        "Session expired"
      );

    }

    if (
      err.name ===
      "JsonWebTokenError"
    ) {

      res.clearCookie(
        "token"
      );

      return unauthorized(
        res,
        "Invalid token"
      );

    }

    console.error(
      "Auth Error:",
      err
    );

    return res
      .status(500)
      .json({

        success:false,

        message:
        "Authentication failed"

      });

  }

};