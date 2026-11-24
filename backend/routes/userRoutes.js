const router =
  require("express").Router();

const bcrypt =
  require("bcryptjs");

const db =
  require("../db");

const auth =
  require("../middleware/auth");

const fullAdmin =
  require("../middleware/fullAdmin");

const logActivity =
  require("../utils/logger");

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

function validRole(role) {
  const roles = [
    "admin",
    "manager",
    "staff",
    "owner",
    "superadmin"
  ];

  role = clean(role)
    .toLowerCase();

  return roles.includes(role)
    ? role
    : "staff";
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

function isFullAdminRole(role) {
  return ["admin", "owner", "superadmin"].includes(
    clean(role).toLowerCase()
  );
}

function isOwnerRole(role) {
  return ["owner", "superadmin"].includes(
    clean(role).toLowerCase()
  );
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

function emit(req) {
  req.app
    .get("io")
    ?.emit(
      "usersUpdated"
    );
}

function getUser(id) {
  return db.get(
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
    [id]
  );
}

/* =======================================
   GET USERS
======================================= */

router.get(
  "/",
  auth,
  fullAdmin,
  (req, res) => {
    try {
      const q = clean(
        req.query.q
      );

      let limit =
        num(
          req.query.limit
        ) || 100;

      let page =
        num(
          req.query.page
        ) || 1;

      if (limit > 500)
        limit = 500;

      if (page < 1)
        page = 1;

      const offset =
        (page - 1) *
        limit;

      let where = "";
      const params = [];

      if (q) {
        where = `
          WHERE
            username LIKE ?
            OR role LIKE ?
        `;

        params.push(
          `%${q}%`,
          `%${q}%`
        );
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
   ADD USER
======================================= */

router.post(
  "/",
  auth,
  fullAdmin,
  async (req, res) => {
    try {
      const username =
        clean(
          req.body.username
        );

      const password =
        clean(
          req.body.password
        );

      const role =
        validRole(
          req.body.role
        );

      if (
        ["owner", "superadmin"].includes(role) &&
        !["owner", "superadmin"].includes(String(req.user.role || "").toLowerCase())
      ) {
        return res.status(403).json({
          success: false,
          message: "Only an owner or superadmin can assign this role"
        });
      }

      const branchId =
        num(
          req.body.branch_id
        ) || 1;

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

      logActivity(
        req.user,
        "ADD_USER",
        username,
        req.ip
      );

      emit(req);

      return res.json({
        success: true,
        message:
          "User created successfully"
      });
    } catch {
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
  fullAdmin,
  (req, res) => {
    try {
      const id = num(
        req.params.id
      );

      const row =
        getUser(id);

      if (!row) {
        return res.status(404).json({
          success: false,
          message:
            "User not found"
        });
      }

      const actorCanManageOwners =
        isOwnerRole(req.user.role);

      if (
        isOwnerRole(row.role) &&
        !actorCanManageOwners
      ) {
        return res.status(403).json({
          success: false,
          message: "Only an owner or superadmin can manage owner accounts"
        });
      }

      let role =
        req.body.role === undefined
          ? clean(row.role).toLowerCase()
          : validRole(req.body.role);

      if (
        ["owner", "superadmin"].includes(role) &&
        !["owner", "superadmin"].includes(String(req.user.role || "").toLowerCase())
      ) {
        return res.status(403).json({
          success: false,
          message: "Only an owner or superadmin can assign this role"
        });
      }

      let isActive =
        req.body.is_active === undefined
          ? (Number(row.is_active) === 0 ? 0 : 1)
          : (num(req.body.is_active) === 0 ? 0 : 1);

      const branchId =
        req.body.branch_id === undefined
          ? (num(row.branch_id) || 1)
          : (num(req.body.branch_id) || 1);

      if (id === 1) {
        role = "admin";
        isActive = 1;
      }

      if (
        req.user.id === id &&
        isActive === 0
      ) {
        return res.status(400).json({
          success: false,
          message: "You cannot disable yourself"
        });
      }

      if (
        req.user.id === id &&
        !isFullAdminRole(role)
      ) {
        return res.status(400).json({
          success: false,
          message: "You cannot remove your own full-admin access"
        });
      }

      if (
        isOwnerRole(row.role) &&
        (!isOwnerRole(role) || isActive === 0) &&
        countOtherActiveUsersWithRoles(id, ["owner", "superadmin"]) === 0
      ) {
        return res.status(400).json({
          success: false,
          message: "The last active owner cannot be demoted or disabled"
        });
      }

      if (
        isFullAdminRole(row.role) &&
        (!isFullAdminRole(role) || isActive === 0) &&
        countOtherActiveUsersWithRoles(id, ["admin", "owner", "superadmin"]) === 0
      ) {
        return res.status(400).json({
          success: false,
          message: "The last active administrator cannot be demoted or disabled"
        });
      }

      db.run(
        `
        UPDATE users
        SET
          role=?,
          branch_id=?,
          is_active=?,
          token_version=COALESCE(token_version, 0) + 1
        WHERE id=?
        `,
        [
          role,
          branchId,
          isActive,
          id
        ]
      );

      logActivity(
        req.user,
        "UPDATE_USER",
        row.username,
        req.ip
      );

      emit(req);

      return res.json({
        success: true,
        message:
          "User updated successfully"
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to update user"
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
  fullAdmin,
  async (req, res) => {
    try {
      const id = num(
        req.params.id
      );

      const password =
        clean(
          req.body.password
        );

      if (
        !validPassword(
          password
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Weak password"
        });
      }

      const row =
        getUser(id);

      if (!row) {
        return res.status(404).json({
          success: false,
          message:
            "User not found"
        });
      }

      if (
        isOwnerRole(row.role) &&
        !isOwnerRole(req.user.role)
      ) {
        return res.status(403).json({
          success: false,
          message: "Only an owner or superadmin can reset an owner account password"
        });
      }

      const hash =
        await bcrypt.hash(
          password,
          ROUNDS
        );

      db.run(
        `
        UPDATE users
        SET password=?,
            token_version=COALESCE(token_version, 0) + 1
        WHERE id=?
        `,
        [
          hash,
          id
        ]
      );

      logActivity(
        req.user,
        "RESET_PASSWORD",
        row.username,
        req.ip
      );

      return res.json({
        success: true,
        message:
          "Password reset successfully"
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to reset password"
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
  fullAdmin,
  (req, res) => {
    try {
      const id = num(
        req.params.id
      );

      if (
        req.user.id === id
      ) {
        return res.status(400).json({
          success: false,
          message:
            "You cannot delete yourself"
        });
      }

      if (id === 1) {
        return res.status(400).json({
          success: false,
          message:
            "Main admin cannot be deleted"
        });
      }

      const row =
        getUser(id);

      if (!row) {
        return res.status(404).json({
          success: false,
          message:
            "User not found"
        });
      }

      if (
        isOwnerRole(row.role) &&
        !isOwnerRole(req.user.role)
      ) {
        return res.status(403).json({
          success: false,
          message: "Only an owner or superadmin can disable an owner account"
        });
      }

      if (
        isOwnerRole(row.role) &&
        countOtherActiveUsersWithRoles(id, ["owner", "superadmin"]) === 0
      ) {
        return res.status(400).json({
          success: false,
          message: "The last active owner cannot be disabled"
        });
      }

      if (
        isFullAdminRole(row.role) &&
        countOtherActiveUsersWithRoles(id, ["admin", "owner", "superadmin"]) === 0
      ) {
        return res.status(400).json({
          success: false,
          message: "The last active administrator cannot be disabled"
        });
      }

      db.run(
        `
        UPDATE users
        SET is_active=0,
            token_version=COALESCE(token_version, 0) + 1
        WHERE id=?
        `,
        [id]
      );

      logActivity(
        req.user,
        "DELETE_USER",
        row.username,
        req.ip
      );

      emit(req);

      return res.json({
        success: true,
        message:
          "User disabled successfully"
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to delete user"
      });
    }
  }
);

module.exports =
  router;