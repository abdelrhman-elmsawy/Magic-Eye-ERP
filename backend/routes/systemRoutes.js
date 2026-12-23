const router =
  require("express").Router();
const { apiRateLimit } = require("../middleware/rateLimit");
router.use(apiRateLimit);

const os =
  require("os");

const fs =
  require("fs");

const path =
  require("path");

const db =
  require("../db");

const auth =
  require("../middleware/auth");

const fullAdmin =
  require("../middleware/fullAdmin");
const branchContext = require("../middleware/branchContext");
const { isOwnerRole } = require("../utils/rolePolicy");
const { getPagination } = require("../utils/pagination");

/* ==========================================
   HELPERS
========================================== */

function clean(v) {
  return String(v || "").trim();
}

function ownerOnly(req, res, next) {
  if (!isOwnerRole(req.user?.role)) {
    return res.status(403).json({
      success: false,
      message: "Only an owner or superadmin can access application-wide system data"
    });
  }
  return next();
}

function emit(req) {
  req.app
    .get("io")
    ?.emit(
      "systemUpdated"
    );
}

function addLog(
  userId,
  action,
  details = ""
) {
  try {
    db.run(
      `
      INSERT INTO logs
      (user_id, action, details)
      VALUES (?,?,?)
      `,
      [
        userId,
        action,
        details
      ]
    );
  } catch {}
}

function getSetting(
  key,
  fallback = ""
) {
  const row =
    db.get(
      `
      SELECT value
      FROM settings
      WHERE key=?
      LIMIT 1
      `,
      [key]
    );

  return row
    ? row.value
    : fallback;
}

function setSetting(
  key,
  value
) {
  db.run(
    `
    INSERT INTO settings (key,value)
    VALUES (?,?)
    ON CONFLICT(key)
    DO UPDATE SET value=excluded.value
    `,
    [
      key,
      String(value)
    ]
  );
}

function persistSettings(data) {
  const save = db.transaction(() => {
    Object.entries(data).forEach(([key, value]) => {
      setSetting(key, value);
    });
  });
  save.immediate();
}

// Settings logos are data URLs. Bound the API value to the renderer's 2 MiB source-file limit.
const MAX_LOGO_VALUE_LENGTH = 2_796_332;

const DEFAULTS = {
  company_name:
    "Magic Eye Store",
  phone: "",
  address: "",
  currency: "EGP",
  theme: "dark",
  language: "ar",
  printer_width:
    "80mm",
  logo: "",
  license_key: ""
};

/* ==========================================
   GET SETTINGS
========================================== */

router.get(
  "/settings",
  auth,
  ownerOnly,
  (req, res) => {
    try {
      const data = {};

      Object.keys(
        DEFAULTS
      ).forEach((k) => {
        data[k] =
          getSetting(
            k,
            DEFAULTS[k]
          );
      });

      if (data.license_key) {
        const keyStr = String(data.license_key);
        data.license_key = keyStr.length > 8
          ? `****${keyStr.slice(-4)}`
          : "****";
      }

      return res.json({
        success: true,
        data
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to load settings"
      });
    }
  }
);

/* ==========================================
   UPDATE SETTINGS
========================================== */

router.put(
  "/settings",
  auth,
  ownerOnly,
  (req, res) => {
    try {
      const logo = clean(req.body.logo);
      if (logo.length > MAX_LOGO_VALUE_LENGTH) {
        return res.status(413).json({
          success: false,
          message: "Logo must not exceed the 2 MB source-image limit"
        });
      }
      if (logo && !/^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)) {
        return res.status(400).json({
          success: false,
          message: "Logo must be a valid base64 PNG, JPEG, or WebP image data URL"
        });
      }

      const data = {
        company_name:
          clean(
            req.body
              .company_name
          ) ||
          DEFAULTS.company_name,

        phone:
          clean(req.body.phone),

        address:
          clean(req.body.address),

        currency:
          clean(
            req.body
              .currency
          ) ||
          getSetting("currency", DEFAULTS.currency),

        theme:
          clean(
            req.body
              .theme
          ) ||
          getSetting("theme", DEFAULTS.theme),

        language:
          clean(
            req.body
              .language
          ) ||
          getSetting("language", DEFAULTS.language),

        printer_width:
          clean(
            req.body
              .printer_width
          ) ||
          getSetting("printer_width", DEFAULTS.printer_width),

        logo,

        license_key:
          req.body.license_key === undefined ||
          clean(req.body.license_key).startsWith("****")
            ? getSetting("license_key", DEFAULTS.license_key)
            : clean(req.body.license_key)
      };

      persistSettings(data);

      addLog(
        req.user.id,
        "UPDATE_SETTINGS",
        data.company_name
      );

      emit(req);

      return res.json({
        success: true,
        message:
          "Settings updated successfully"
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to update settings"
      });
    }
  }
);

/* ==========================================
   RESET SETTINGS
========================================== */

router.post(
  "/reset-settings",
  auth,
  ownerOnly,
  (req, res) => {
    try {
      persistSettings(DEFAULTS);

      addLog(
        req.user.id,
        "RESET_SETTINGS",
        "Defaults restored"
      );

      emit(req);

      return res.json({
        success: true,
        message:
          "Settings reset successfully"
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to reset settings"
      });
    }
  }
);

/* ==========================================
   BACKUP
========================================== */

router.post(
  "/backup",
  auth,
  ownerOnly,
  async (req, res) => {
    try {
      await db.backup();

      addLog(
        req.user.id,
        "BACKUP",
        "Manual backup"
      );

      return res.json({
        success: true,
        message:
          "Backup created successfully"
      });
    } catch (err) {
      console.error("Backup failed:", err);

      return res.status(500).json({
        success: false,
        message:
          "Backup failed"
      });
    }
  }
);

/* ==========================================
   LIST BACKUPS
========================================== */

router.get(
  "/backups",
  auth,
  ownerOnly,
  (req, res) => {
    try {
      const dir = db.backupDirectory;

      if (
        !fs.existsSync(
          dir
        )
      ) {
        return res.json({
          success: true,
          data: []
        });
      }

      const files =
        fs
          .readdirSync(
            dir
          )
          .filter((x) =>
            x.endsWith(
              ".db"
            )
          )
          .map((name) => {
            const full =
              path.join(
                dir,
                name
              );

            const stat =
              fs.statSync(
                full
              );

            return {
              name,
              size:
                stat.size,
              modified:
                stat.mtime
            };
          })
          .sort(
            (a, b) =>
              b.modified -
              a.modified
          );

      return res.json({
        success: true,
        data: files
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to load backups"
      });
    }
  }
);

/* ==========================================
   HEALTH
========================================== */

router.get(
  "/health",
  auth,
  (req, res) => {
    try {
      db.get(
        `SELECT 1`
      );

      return res.json({
        success: true,
        database:
          "connected",
        serverTime:
          new Date().toISOString(),
        uptime:
          process.uptime()
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Health check failed"
      });
    }
  }
);

/* ==========================================
   SYSTEM INFO
========================================== */

router.get(
  "/system-info",
  auth,
  ownerOnly,
  (req, res) => {
    return res.json({
      success: true,
      platform:
        process.platform,
      node:
        process.version,
      env:
        process.env
          .NODE_ENV ||
        "development",
      uptime:
        process.uptime(),
      hostname:
        os.hostname(),
      cpu:
        os.cpus()
          .length,
      memoryTotal:
        os.totalmem(),
      memoryFree:
        os.freemem()
    });
  }
);

/* ==========================================
   BRANCH ACTIVITY AUDIT
========================================== */

// Historical records without branch_id are deliberately excluded. Their
// ownership must never be guessed from a user's current branch assignment.
router.get(
  "/activity",
  auth,
  branchContext,
  fullAdmin,
  (req, res) => {
    try {
      const q = clean(req.query.q).slice(0, 100);
      const action = clean(req.query.action).slice(0, 100);
      const { page, limit, offset } = getPagination(req.query, {
        defaultLimit: 10,
        maxLimit: 50
      });

      const clauses = ["branch_id=?"];
      const params = [req.branchId];

      if (q) {
        const term = `%${q}%`;
        clauses.push("(COALESCE(username, '') LIKE ? OR COALESCE(action, '') LIKE ? OR COALESCE(details, '') LIKE ?)");
        params.push(term, term, term);
      }

      if (action) {
        clauses.push("action=?");
        params.push(action);
      }

      const where = clauses.join(" AND ");
      const total = Number(
        db.get(
          `SELECT COUNT(*) AS total FROM logs WHERE ${where}`,
          params
        )?.total || 0
      );

      const data = db.query(
        `
        SELECT id, user_id, username, action, details, created_at
        FROM logs
        WHERE ${where}
        ORDER BY id DESC
        LIMIT ? OFFSET ?
        `,
        [...params, limit, offset]
      );

      const actions = db.query(
        `
        SELECT DISTINCT action
        FROM logs
        WHERE branch_id=? AND action IS NOT NULL AND action<>''
        ORDER BY action ASC
        LIMIT 50
        `,
        [req.branchId]
      ).map((row) => row.action);

      return res.json({
        success: true,
        data,
        filters: { actions },
        pagination: {
          page,
          limit,
          total
        }
      });
    } catch (error) {
      console.error("Load branch activity error:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to load activity history"
      });
    }
  }
);

/* ==========================================
   DB STATS
========================================== */

router.get(
  "/db-stats",
  auth,
  branchContext,
  fullAdmin,
  (req, res) => {
    try {
      const tables = [
        "users",
        "products",
        "sales",
        "purchases",
        "customers",
        "suppliers",
        "installments"
      ];

      const data = {};

      for (const table of tables) {
        const row =
          db.get(
            `SELECT COUNT(*) total FROM ${table} WHERE branch_id=?`,
            [req.branchId]
          );

        data[table] =
          row?.total || 0;
      }

      return res.json({
        success: true,
        data
      });
    } catch {
      return res.status(500).json({
        success: false,
        message:
          "Failed to load database stats"
      });
    }
  }
);

module.exports =
  router;
