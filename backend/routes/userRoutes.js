const router =
  require("express").Router();
const { apiRateLimit } = require("../middleware/rateLimit");
router.use(apiRateLimit);

const bcrypt =
  require("bcryptjs");

const db =
  require("../db");

const { emitToBranch } = require("../utils/branchSocket");

const auth =
  require("../middleware/auth");

const branchContext = require("../middleware/branchContext");

const fullAdmin =
  require("../middleware/fullAdmin");
const { requirePlanQuota } = require("../saas/tenantContext");

const logActivity =
  require("../utils/logger");

const { getPagination } = require("../utils/pagination");
const { normalizeRole, isFullAdminRole, isOwnerRole } = require("../utils/rolePolicy");

const ROUNDS =
  Number(
    process.env
      .BCRYPT_ROUNDS
  ) || 10;

/* =======================================
   HELPERS
======================================= */

function clean(v) {
  return String(v || "")
    .trim();
}

function num(v) {
  const n = Number(v);
  return isNaN(n) ? 0 : n;
}

function parseActiveStatus(value) {
  if (value === true || value === 1 || value === "1") return 1;
  if (value === false || value === 0 || value === "0") return 0;
  if (typeof value === "string") {
    const normalized = value.trim();
    if (normalized === "1") return 1;
    if (normalized === "0") return 0;
  }
  return undefined;
}

function validUsername(v) {
  return /^[a-zA-Z0-9_]{3,30}$/.test(
    v
  );
}

function validPassword(p) {
  return (
    p.length >= 8 &&
    /[A-Za-z]/.test(p) &&
    /\d/.test(p)
  );
}

function resolveTargetBranch(req, rawBranchId, fallbackBranchId) {
  const branchId = rawBranchId === undefined || rawBranchId === null || rawBranchId === ""
    ? Number(fallbackBranchId)
    : Number(rawBranchId);

  if (!Number.isSafeInteger(branchId) || branchId <= 0) {
    return { error: "Invalid branch selection", status: 400 };
  }

  if (!isOwnerRole(req.user.role) && branchId !== Number(req.branchId)) {
    return {
      error: "Only an owner or superadmin can assign users to another branch",
      status: 403
    };
  }

  const branch = db.get(
    "SELECT id FROM branches WHERE id=? AND is_active=1 LIMIT 1",
    [branchId]
  );
  if (!branch) {
    return {
      error: "The selected branch does not exist or is inactive",
      status: 409
    };
  }

  return { branchId };
}

function countOtherActiveUsersWithRoles(id, roles) {
  const placeholders = roles.map(() => "?").join(",");
  return db.get(
    `
    SELECT COUNT(*) AS total
    FROM users
    WHERE id <> ?
      AND is_active = 1
      AND LOWER(role) IN (${placeholders})
    `,
    [id, ...roles]
  )?.total || 0;
}

function emit(req, branchIds = [req.branchId]) {
  const io = req.app.get("io");
  for (const branchId of new Set(branchIds.map(Number))) {
    emitToBranch(io, branchId, "usersUpdated");
  }
}

function getUser(id, branchId = null) {
  const scoped = Number.isSafeInteger(Number(branchId)) && Number(branchId) > 0;
  let sql = `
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
  `;
  const params = [id];

  if (scoped) {
    sql += " AND branch_id=?";
    params.push(Number(branchId));
  }

  sql += " LIMIT 1";
  return db.get(sql, params);
}

/* =======================================
   GET USERS
======================================= */

router.get(
  "/",
  auth,
  branchContext,
  fullAdmin,
  (req, res) => {
    try {
      const q = clean(
        req.query.q
      );

      const { limit, page, offset } = getPagination(req.query);

      let where = "WHERE branch_id=?";
      const params = [req.branchId];

      if (q) {
        where = `
          WHERE branch_id=? AND (
            username LIKE ?
            OR role LIKE ?
          )
        `;

        params.push(`%${q}%`, `%${q}%`);
      }

      const rows =
        db.query(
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
          ${where}
          ORDER BY id DESC
          LIMIT ?
          OFFSET ?
          `,
          [
            ...params,
            limit,
            offset
          ]
        );

      const total =
        db.get(
          `
          SELECT COUNT(*) total
          FROM users
          ${where}
          `,
          params
        )?.total || 0;

      return res.json({
        success: true,
        data: rows,
        pagination: {
          page,
          limit,
          total
        }
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to load users"
      });
    }
  }
);

/* =======================================
   GET USER
======================================= */

router.get(
  "/:id",
  auth,
  branchContext,
  fullAdmin,
  (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid user id"
        });
      }

      const row = getUser(
        id,
        isOwnerRole(req.user.role) ? null : req.branchId
      );
      if (!row) {
        return res.status(404).json({
          success: false,
          message: "User not found"
        });
      }

      return res.json({
        success: true,
        data: row
      });
    } catch {
      return res.status(500).json({
        success: false,
        message: "Failed to load user"
      });
    }
  }
);

/* =======================================
   ADD USER
======================================= */

router.post(
  "/",
  auth,
  branchContext,
  fullAdmin,
  requirePlanQuota("users"),
  async (req, res) => {
    try {
      const username =
        clean(
          req.body.username
        );

      const password = typeof req.body?.password === "string"
        ? req.body.password
        : "";

      const role = req.body.role === undefined
        ? "staff"
        : normalizeRole(req.body.role);

      if (!role) {
        return res.status(400).json({ success: false, message: "Unsupported role" });
      }

      if (
        ["owner", "superadmin"].includes(role) &&
        !["owner", "superadmin"].includes(String(req.user.role || "").toLowerCase())
      ) {
        return res.status(403).json({
          success: false,
          message: "Only an owner or superadmin can assign this role"
        });
      }

      const branchResolution = resolveTargetBranch(
        req,
        req.body.branch_id,
        req.branchId
      );
      if (branchResolution.error) {
        return res.status(branchResolution.status).json({
          success: false,
          message: branchResolution.error
        });
      }
      const branchId = branchResolution.branchId;

      if (
        !validUsername(
          username
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid username"
        });
      }

      if (
        !validPassword(
          password
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Password must be at least 8 chars and contain letters + numbers"
        });
      }

      const exists =
        db.get(
          `
          SELECT id
          FROM users
          WHERE LOWER(username)=LOWER(?)
          LIMIT 1
          `,
          [username]
        );

      if (exists) {
        return res.status(400).json({
          success: false,
          message:
            "Username already exists"
        });
      }

      const hash =
        await bcrypt.hash(
          password,
          ROUNDS
        );

      // Re-check and insert under one IMMEDIATE transaction. The database
      // triggers are the final guard for every writer, including non-API paths.
      const createUser = db.transaction(() => {
        const duplicate = db.get(
          "SELECT id FROM users WHERE LOWER(username)=LOWER(?) LIMIT 1",
          [username]
        );
        if (duplicate) return false;

        db.run(
          `
          INSERT INTO users
          (
            username,
            password,
            role,
            branch_id,
            is_active,
            last_seen
          )
          VALUES (?,?,?,?,1,CURRENT_TIMESTAMP)
          `,
          [
            username,
            hash,
            role,
            branchId
          ]
        );

        return true;
      });

      if (!createUser.immediate()) {
        return res.status(400).json({
          success: false,
          message: "Username already exists"
        });
      }

      logActivity(
        req.user,
        "ADD_USER",
        username,
        req.ip,
        req.branchId
      );

      emit(req, [branchId]);

      return res.json({
        success: true,
        message:
          "User created successfully"
      });
    } catch (error) {
      const message = String(error?.message || "");
      if (
        /Username already exists \(case-insensitive\)|UNIQUE constraint failed: users\.username/i.test(message)
      ) {
        return res.status(400).json({
          success: false,
          message: "Username already exists"
        });
      }

      console.error("User creation failed:", message);
      return res.status(500).json({
        success: false,
        message:
          "Failed to create user"
      });
    }
  }
);

/* =======================================
   UPDATE USER
======================================= */

router.put(
  "/:id",
  auth,
  branchContext,
  fullAdmin,
  (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "Invalid user id" });
      }

      const body = req.body || {};
      const actorCanManageOwners = isOwnerRole(req.user.role);
      const hasUsername = Object.prototype.hasOwnProperty.call(body, "username");
      const hasActiveStatus = Object.prototype.hasOwnProperty.call(body, "is_active");
      const requestedUsername = hasUsername ? clean(body.username) : null;
      const parsedActiveStatus = hasActiveStatus
        ? parseActiveStatus(body.is_active)
        : null;

      if (hasUsername && !validUsername(requestedUsername)) {
        return res.status(400).json({
          success: false,
          message: "Invalid username"
        });
      }

      if (hasActiveStatus && parsedActiveStatus === undefined) {
        return res.status(400).json({
          success: false,
          message: "is_active must be a boolean or 0/1"
        });
      }

      // Keep target lookup, privilege invariants, username uniqueness, and the
      // write in one IMMEDIATE transaction. This prevents concurrent admin
      // requests from demoting/disabling the final active administrator.
      const result = db.transaction(() => {
        const row = getUser(id, actorCanManageOwners ? null : req.branchId);
        if (!row) {
          return { error: { status: 404, message: "User not found" } };
        }

        if (isOwnerRole(row.role) && !actorCanManageOwners) {
          return {
            error: {
              status: 403,
              message: "Only an owner or superadmin can manage owner accounts"
            }
          };
        }

        let role = body.role === undefined
          ? normalizeRole(row.role || "staff")
          : normalizeRole(body.role);

        if (!role) {
          return {
            error: {
              status: 400,
              message: "Unsupported role. Select a supported role."
            }
          };
        }

        if (isOwnerRole(role) && !actorCanManageOwners) {
          return {
            error: {
              status: 403,
              message: "Only an owner or superadmin can assign this role"
            }
          };
        }

        const isActive = hasActiveStatus
          ? parsedActiveStatus
          : (Number(row.is_active) === 0 ? 0 : 1);

        const branchResolution = resolveTargetBranch(
          req,
          body.branch_id,
          row.branch_id
        );
        if (branchResolution.error) {
          return {
            error: {
              status: branchResolution.status,
              message: branchResolution.error
            }
          };
        }
        const branchId = branchResolution.branchId;

        if (id === 1 && branchId !== Number(row.branch_id)) {
          return {
            error: {
              status: 400,
              message: "The primary administrator cannot be moved to another branch"
            }
          };
        }

        if (id === 1) {
          if (role !== normalizeRole(row.role)) {
            return {
              error: {
                status: 400,
                message: "The primary administrator role cannot be changed"
              }
            };
          }
          if (isActive === 0) {
            return {
              error: {
                status: 400,
                message: "The primary administrator cannot be disabled"
              }
            };
          }
        }

        if (id === 1 && hasUsername && requestedUsername !== row.username) {
          return {
            error: {
              status: 400,
              message: "The primary administrator username cannot be changed"
            }
          };
        }

        if (Number(req.user.id) === id && isActive === 0) {
          return {
            error: {
              status: 400,
              message: "You cannot disable yourself"
            }
          };
        }

        if (Number(req.user.id) === id && !isFullAdminRole(role)) {
          return {
            error: {
              status: 400,
              message: "You cannot remove your own full-admin access"
            }
          };
        }

        if (
          Number(row.is_active) === 1 &&
          isOwnerRole(row.role) &&
          (!isOwnerRole(role) || isActive === 0) &&
          countOtherActiveUsersWithRoles(id, ["owner", "superadmin"]) === 0
        ) {
          return {
            error: {
              status: 400,
              message: "The last active owner cannot be demoted or disabled"
            }
          };
        }

        if (
          Number(row.is_active) === 1 &&
          isFullAdminRole(row.role) &&
          (!isFullAdminRole(role) || isActive === 0) &&
          countOtherActiveUsersWithRoles(id, ["admin", "owner", "superadmin"]) === 0
        ) {
          return {
            error: {
              status: 400,
              message: "The last active administrator cannot be demoted or disabled"
            }
          };
        }

        const username = hasUsername ? requestedUsername : row.username;
        if (hasUsername) {
          const duplicate = db.get(
            "SELECT id FROM users WHERE LOWER(username)=LOWER(?) AND id<>? LIMIT 1",
            [username, id]
          );
          if (duplicate) {
            return {
              error: {
                status: 400,
                message: "Username already exists"
              }
            };
          }
        }

        const updated = db.run(
          `
          UPDATE users
          SET
            username=?,
            role=?,
            branch_id=?,
            is_active=?,
            token_version=COALESCE(token_version, 0) + 1
          WHERE id=?${actorCanManageOwners ? "" : " AND branch_id=?"}
          `,
          [
            username,
            role,
            branchId,
            isActive,
            id,
            ...(!actorCanManageOwners ? [req.branchId] : [])
          ]
        );

        if (updated.changes !== 1) {
          return { error: { status: 404, message: "User not found" } };
        }

        return {
          row,
          username,
          branchId
        };
      }).immediate();

      if (result.error) {
        return res.status(result.error.status).json({
          success: false,
          message: result.error.message
        });
      }

      logActivity(
        req.user,
        "UPDATE_USER",
        result.username === result.row.username
          ? result.row.username
          : result.row.username + " -> " + result.username,
        req.ip,
        req.branchId
      );

      emit(req, [result.row.branch_id, result.branchId]);

      return res.json({
        success: true,
        message: "User updated successfully"
      });
    } catch (error) {
      const message = String(error?.message || "");
      if (/Username already exists \(case-insensitive\)|UNIQUE constraint failed: users\.username/i.test(message)) {
        return res.status(400).json({
          success: false,
          message: "Username already exists"
        });
      }

      return res.status(500).json({
        success: false,
        message: "Failed to update user"
      });
    }
  }
);

/* =======================================
   RESET PASSWORD
======================================= */

router.put(
  "/:id/password",
  auth,
  branchContext,
  fullAdmin,
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "Invalid user id" });
      }

      const password = typeof req.body?.password === "string"
        ? req.body.password
        : "";
      if (!validPassword(password)) {
        return res.status(400).json({
          success: false,
          message: "Password must be at least 8 chars and contain letters + numbers"
        });
      }

      const actorCanManageOwners = isOwnerRole(req.user.role);
      const existing = getUser(id, actorCanManageOwners ? null : req.branchId);
      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "User not found"
        });
      }
      if (isOwnerRole(existing.role) && !actorCanManageOwners) {
        return res.status(403).json({
          success: false,
          message: "Only an owner or superadmin can reset an owner account password"
        });
      }

      const hash = await bcrypt.hash(password, ROUNDS);
      const result = db.transaction(() => {
        const row = getUser(id, actorCanManageOwners ? null : req.branchId);
        if (!row) {
          return { error: { status: 404, message: "User not found" } };
        }
        if (isOwnerRole(row.role) && !actorCanManageOwners) {
          return {
            error: {
              status: 403,
              message: "Only an owner or superadmin can reset an owner account password"
            }
          };
        }

        const updated = db.run(
          `
          UPDATE users
          SET password=?,
              token_version=COALESCE(token_version, 0) + 1
          WHERE id=?${actorCanManageOwners ? "" : " AND branch_id=?"}
          `,
          [
            hash,
            id,
            ...(!actorCanManageOwners ? [req.branchId] : [])
          ]
        );
        if (updated.changes !== 1) {
          return { error: { status: 404, message: "User not found" } };
        }
        return { row };
      }).immediate();

      if (result.error) {
        return res.status(result.error.status).json({
          success: false,
          message: result.error.message
        });
      }

      logActivity(
        req.user,
        "RESET_PASSWORD",
        result.row.username,
        req.ip,
        req.branchId
      );

      return res.json({
        success: true,
        message: "Password reset successfully"
      });
    } catch {
      return res.status(500).json({
        success: false,
        message: "Failed to reset password"
      });
    }
  }
);

/* =======================================
   DELETE USER (SOFT)
======================================= */

router.delete(
  "/:id",
  auth,
  branchContext,
  fullAdmin,
  (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "Invalid user id" });
      }

      const actorCanManageOwners = isOwnerRole(req.user.role);
      const result = db.transaction(() => {
        const row = getUser(id, actorCanManageOwners ? null : req.branchId);
        if (!row) {
          return { error: { status: 404, message: "User not found" } };
        }

        if (Number(req.user.id) === id) {
          return {
            error: {
              status: 400,
              message: "You cannot delete yourself"
            }
          };
        }

        if (id === 1) {
          return {
            error: {
              status: 400,
              message: "Main admin cannot be deleted"
            }
          };
        }

        if (isOwnerRole(row.role) && !actorCanManageOwners) {
          return {
            error: {
              status: 403,
              message: "Only an owner or superadmin can disable an owner account"
            }
          };
        }

        if (
          Number(row.is_active) === 1 &&
          isOwnerRole(row.role) &&
          countOtherActiveUsersWithRoles(id, ["owner", "superadmin"]) === 0
        ) {
          return {
            error: {
              status: 400,
              message: "The last active owner cannot be disabled"
            }
          };
        }

        if (
          Number(row.is_active) === 1 &&
          isFullAdminRole(row.role) &&
          countOtherActiveUsersWithRoles(id, ["admin", "owner", "superadmin"]) === 0
        ) {
          return {
            error: {
              status: 400,
              message: "The last active administrator cannot be disabled"
            }
          };
        }

        const updated = db.run(
          `
          UPDATE users
          SET is_active=0,
              token_version=COALESCE(token_version, 0) + 1
          WHERE id=?${actorCanManageOwners ? "" : " AND branch_id=?"}
          `,
          [
            id,
            ...(!actorCanManageOwners ? [req.branchId] : [])
          ]
        );
        if (updated.changes !== 1) {
          return { error: { status: 404, message: "User not found" } };
        }

        return { row };
      }).immediate();

      if (result.error) {
        return res.status(result.error.status).json({
          success: false,
          message: result.error.message
        });
      }

      logActivity(
        req.user,
        "DELETE_USER",
        result.row.username,
        req.ip,
        req.branchId
      );

      emit(req, [result.row.branch_id]);

      return res.json({
        success: true,
        message: "User disabled successfully"
      });
    } catch {
      return res.status(500).json({
        success: false,
        message: "Failed to delete user"
      });
    }
  }
);

module.exports =
  router;