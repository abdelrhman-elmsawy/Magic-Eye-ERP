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

const bcrypt =
  require("bcryptjs");

const Database =
  require("better-sqlite3");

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
  userOrReq,
  action,
  details = ""
) {
  try {
    const isReq = Boolean(userOrReq && typeof userOrReq === "object" && userOrReq.user);
    const userId = isReq ? userOrReq.user.id : userOrReq;
    const username = isReq ? (userOrReq.user.username || null) : null;
    const ipAddress = isReq ? (userOrReq.ip || null) : null;
    const branchId = isReq ? (userOrReq.user.branch_id || null) : null;

    db.run(
      `
      INSERT INTO logs
      (user_id, username, action, details, ip_address, branch_id)
      VALUES (?,?,?,?,?,?)
      `,
      [
        userId,
        username,
        action,
        details,
        ipAddress,
        branchId
      ]
    );
  } catch {}
}

const SAFE_BACKUP_FILENAME = /^[A-Za-z0-9._-]+\.(?:db|db\.enc)$/;

function resolveSafeBackupPath(filename) {
  const name = clean(filename);
  if (!SAFE_BACKUP_FILENAME.test(name) || name.includes("..")) {
    return null;
  }
  const baseDir = path.resolve(db.backupDirectory);
  const fullPath = path.resolve(baseDir, name);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    return null;
  }
  return { name, fullPath };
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
        req,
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
        req,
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
      const artifactPath = await db.backup();

      addLog(
        req,
        "BACKUP",
        `Manual backup: ${path.basename(artifactPath || "")}`
      );

      return res.json({
        success: true,
        file: artifactPath ? path.basename(artifactPath) : null,
        encrypted: Boolean(artifactPath && artifactPath.endsWith(".db.enc")),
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
            x.endsWith(".db") ||
            x.endsWith(".db.enc")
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
              encrypted: name.endsWith(".db.enc"),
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
   DOWNLOAD BACKUP (OWNER ONLY)
========================================== */

router.get(
  "/backups/:name/download",
  auth,
  ownerOnly,
  (req, res) => {
    try {
      const resolved = resolveSafeBackupPath(req.params.name);
      if (!resolved || !fs.existsSync(resolved.fullPath)) {
        return res.status(404).json({
          success: false,
          message: "Backup file not found"
        });
      }

      addLog(req, "DOWNLOAD_BACKUP", resolved.name);
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${resolved.name}"`
      );
      return res.sendFile(resolved.fullPath);
    } catch {
      return res.status(500).json({
        success: false,
        message: "Failed to download backup"
      });
    }
  }
);

/* ==========================================
   STAGE VERIFIED BACKUP RESTORE (OWNER ONLY)
========================================== */

router.post(
  "/backups/restore",
  auth,
  ownerOnly,
  async (req, res) => {
    let tempDecryptedPath = null;
    try {
      const filename = clean(req.body?.filename);
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      if (!filename || !password) {
        return res.status(400).json({
          success: false,
          message: "Backup filename and owner password are required"
        });
      }

      const owner = db.get("SELECT id, password FROM users WHERE id = ? LIMIT 1", [req.user.id]);
      if (!owner || !(await bcrypt.compare(password, owner.password))) {
        return res.status(401).json({
          success: false,
          message: "Owner password verification failed"
        });
      }

      const resolved = resolveSafeBackupPath(filename);
      if (!resolved || !fs.existsSync(resolved.fullPath)) {
        return res.status(404).json({
          success: false,
          message: "Backup file not found"
        });
      }

      const dbDirectory = path.dirname(db.dbPath);
      const stagingPath = path.join(dbDirectory, "restore-pending.db");
      let inspectPath = resolved.fullPath;

      if (resolved.name.endsWith(".db.enc")) {
        const key = process.env.BACKUP_ENCRYPTION_KEY;
        if (!key) {
          return res.status(400).json({
            success: false,
            message: "BACKUP_ENCRYPTION_KEY is required to restore an encrypted backup"
          });
        }
        const { decryptBackupFile } = require("../utils/encryptedBackup");
        tempDecryptedPath = path.join(dbDirectory, `restore-verify-${Date.now()}.tmp.db`);
        decryptBackupFile(resolved.fullPath, tempDecryptedPath, key);
        inspectPath = tempDecryptedPath;
      }

      // Validate SQLite magic header, integrity_check, and core schema before staging.
      const headerBuf = Buffer.alloc(16);
      const fd = fs.openSync(inspectPath, "r");
      try {
        fs.readSync(fd, headerBuf, 0, 16, 0);
      } finally {
        fs.closeSync(fd);
      }
      if (headerBuf.toString("ascii", 0, 15) !== "SQLite format 3") {
        return res.status(400).json({
          success: false,
          message: "Selected file is not a valid SQLite database backup"
        });
      }

      let probe;
      try {
        probe = new Database(inspectPath, { readonly: true, fileMustExist: true });
        const integrity = probe.pragma("integrity_check", { simple: true });
        const hasUsers = probe
          .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='users'")
          .get();
        if (String(integrity).toLowerCase() !== "ok" || !hasUsers) {
          return res.status(400).json({
            success: false,
            message: "Backup failed integrity or schema verification"
          });
        }
      } finally {
        if (probe?.open) probe.close();
      }

      // Create an automatic safety backup of current live data before staging restore.
      const safetyBackupPath = await db.backup();
      fs.copyFileSync(inspectPath, stagingPath);

      addLog(
        req,
        "STAGE_BACKUP_RESTORE",
        `Staged ${resolved.name} (safety backup: ${path.basename(safetyBackupPath || "")})`
      );

      return res.json({
        success: true,
        staged: true,
        restartRequired: true,
        safetyBackup: safetyBackupPath ? path.basename(safetyBackupPath) : null,
        message: "Backup verified and staged. Restart Magic Eye ERP to complete the restore."
      });
    } catch (err) {
      console.error("Restore stage failed:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to verify and stage backup restore"
      });
    } finally {
      if (tempDecryptedPath && fs.existsSync(tempDecryptedPath)) {
        try { fs.unlinkSync(tempDecryptedPath); } catch {}
      }
    }
  }
);

/* ==========================================
   SAFE FACTORY RESET (OWNER ONLY)
   Creates a mandatory safety backup first, then stages a clean-slate reset.
========================================== */

router.post(
  "/factory-reset",
  auth,
  ownerOnly,
  async (req, res) => {
    try {
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      const confirmCompanyName = clean(req.body?.confirmCompanyName);
      const confirmPhrase = clean(req.body?.confirmPhrase);

      if (!password || confirmPhrase !== "RESET_ALL_DATA") {
        return res.status(400).json({
          success: false,
          message: "Owner password and exact confirmation phrase RESET_ALL_DATA are required"
        });
      }

      const currentCompany = clean(getSetting("company_name", DEFAULTS.company_name));
      if (!confirmCompanyName || confirmCompanyName !== currentCompany) {
        return res.status(400).json({
          success: false,
          message: "Company name confirmation does not match current settings"
        });
      }

      const owner = db.get("SELECT id, password FROM users WHERE id = ? LIMIT 1", [req.user.id]);
      if (!owner || !(await bcrypt.compare(password, owner.password))) {
        return res.status(401).json({
          success: false,
          message: "Owner password verification failed"
        });
      }

      // Mandatory safety backup before staging a fresh database reset.
      const safetyBackupPath = await db.backup();
      const flagPath = path.join(path.dirname(db.dbPath), "factory-reset-pending.flag");
      fs.writeFileSync(
        flagPath,
        JSON.stringify({
          requestedAt: new Date().toISOString(),
          requestedBy: req.user.username,
          safetyBackup: safetyBackupPath ? path.basename(safetyBackupPath) : null
        })
      );

      addLog(
        req,
        "FACTORY_RESET_STAGED",
        `Safety backup: ${path.basename(safetyBackupPath || "")}`
      );

      return res.json({
        success: true,
        staged: true,
        restartRequired: true,
        safetyBackup: safetyBackupPath ? path.basename(safetyBackupPath) : null,
        message: "Safety backup created and factory reset staged. Restart Magic Eye ERP to start fresh."
      });
    } catch (err) {
      console.error("Factory reset staging failed:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to stage factory reset"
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
