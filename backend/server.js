const path = require("path");

require("dotenv").config({
  path: path.join(__dirname, ".env")
});

const express = require("express");
const http = require("http");
const fs = require("fs");
const crypto = require("crypto");

const helmet = require("helmet");
const compression = require("compression");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const { doubleCsrf } = require("csrf-csrf");

const { Server } = require("socket.io");

const db = require("./db");
const { resolveSocketBranch, branchRoom } = require("./utils/branchSocket");
const { createUploadStaticMiddleware } = require("./utils/uploadStatic");
const { createClientCorsMiddleware } = require("./utils/clientCors");
const { apiRateLimit, uploadsRateLimit } = require("./middleware/rateLimit");
const auth = require("./middleware/auth");
const { resolveTenantContextMiddleware } = require("./saas/tenantContext");
const { getControlPlaneDb, resetControlPlaneSingleton } = require("./saas/controlPlaneDb");
const { getTenantDb, closeAllTenantDbs } = require("./saas/tenantDbManager");

/* ==================================
   CONFIG
================================== */

const app = express();
const server = http.createServer(app);

const PORT =
  Number(process.env.PORT) ||
  5000;

const NODE_ENV =
  process.env.NODE_ENV ||
  "development";

const JWT_SECRET =
  process.env.JWT_SECRET ||
  (NODE_ENV === "development"
    ? crypto.randomBytes(48).toString("hex")
    : null);

if (!JWT_SECRET) {
  throw new Error(
    "JWT_SECRET must be configured outside development"
  );
}

if (
  NODE_ENV !== "development" &&
  Buffer.byteLength(JWT_SECRET, "utf8") < 32
) {
  throw new Error(
    "JWT_SECRET must contain at least 32 bytes outside development"
  );
}

process.env.JWT_SECRET = JWT_SECRET;

const { getAllowedClientOrigins } = require("./utils/clientOrigins");
const CLIENT_URLS = getAllowedClientOrigins(process.env);

/* ==================================
   DIRS
================================== */

const ROOT = __dirname;
const APP_DATA_DIR = process.env.APP_DATA_DIR || ROOT;

const LOGS =
  path.join(APP_DATA_DIR, "logs");

const UPLOADS =
  path.join(APP_DATA_DIR, "uploads");

[LOGS, UPLOADS].forEach(
  (dir) => {
    if (
      !fs.existsSync(dir)
    ) {
      fs.mkdirSync(
        dir,
        {
          recursive: true
        }
      );
    }
  }
);

/* ==================================
   BASIC APP
================================== */

app.set(
  "trust proxy",
  1
);

app.disable(
  "x-powered-by"
);

// API consumers keep their own short-lived cache; 304 responses carry no JSON
// body and the frontend treats them as failed source loads.
app.disable("etag");

app.use(
  helmet({
    crossOriginResourcePolicy:false,

    contentSecurityPolicy:{
      directives:{
        defaultSrc:["'self'"],

        scriptSrc:[
          "'self'"
        ],

        styleSrc:[
          "'self'",
          "'unsafe-inline'"
        ],

        imgSrc:[
          "'self'",
          "data:",
          "blob:"
        ],

        connectSrc:[
          "'self'",
          ...CLIENT_URLS,
          `http://localhost:${PORT}`,
          `http://127.0.0.1:${PORT}`,
          `ws://localhost:${PORT}`,
          `ws://127.0.0.1:${PORT}`
        ]
      }
    }
  })
);

app.use(createClientCorsMiddleware(CLIENT_URLS));

app.use(
  compression()
);

// API data is refreshed by the client-side hook. Ignore browser validators so
// list endpoints always return the JSON payload expected by Axios.
app.use(
  "/api",
  (req, res, next) => {
    delete req.headers["if-none-match"];
    delete req.headers["if-modified-since"];
    res.setHeader("Cache-Control", "no-store");
    next();
  }
);

app.use(
  express.json({
    limit: "4mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    }
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "4mb"
  })
);

/* ==================================
   COOKIE PARSER
================================== */

app.use(
  cookieParser()
);

// CSRF origin guard for cookie-authenticated state-changing requests.
const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const ALLOWED_ORIGIN_SET = new Set(CLIENT_URLS);

app.use((req, res, next) => {
  if (!UNSAFE_METHODS.has(req.method)) return next();
  if (!req.cookies?.token) return next();
  if (typeof req.headers.authorization === "string" && req.headers.authorization.startsWith("Bearer ")) {
    return next();
  }

  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;
  let candidateOrigin = null;

  if (originHeader) {
    candidateOrigin = originHeader;
  } else if (refererHeader) {
    try {
      candidateOrigin = new URL(refererHeader).origin;
    } catch {
      return res.status(403).json({
        success: false,
        message: "CSRF protection: invalid referer origin"
      });
    }
  }

  if (!candidateOrigin) {
    return next();
  }

  const hostOrigin = req.headers.host ? `${req.protocol}://${req.headers.host}` : null;
  if (ALLOWED_ORIGIN_SET.has(candidateOrigin) || (hostOrigin && candidateOrigin === hostOrigin)) {
    return next();
  }

  return res.status(403).json({
    success: false,
    message: "CSRF protection: cross-origin request rejected"
  });
});

const CSRF_SECRET =
  process.env.CSRF_SECRET ||
  crypto.createHmac("sha256", JWT_SECRET).update("magic-eye-csrf-token-key").digest("hex");

const { generateCsrfToken, doubleCsrfProtection } = doubleCsrf({
  getSecret: () => CSRF_SECRET,
  getSessionIdentifier: (req) => req.cookies?.token || "",
  cookieName: NODE_ENV === "production" ? "__Host-psifi.x-csrf-token" : "x-csrf-token",
  cookieOptions: {
    sameSite: "strict",
    path: "/",
    secure: NODE_ENV === "production",
    httpOnly: true
  },
  getCsrfTokenFromRequest: (req) => req.headers["x-csrf-token"],
  skipCsrfProtection: (req) => {
    if (typeof req.headers.authorization === "string" && req.headers.authorization.startsWith("Bearer ")) {
      return true;
    }
    if (!req.cookies?.token) {
      return true;
    }
    return false;
  }
});

app.get("/api/csrf-token", (req, res) => {
  return res.json({
    success: true,
    csrfToken: generateCsrfToken(req, res)
  });
});

app.use(doubleCsrfProtection);

/* ==================================
   HELPERS
================================== */

function log(...msg) {
  console.log(
    "[Server]",
    new Date().toISOString(),
    ...msg
  );
}

function error(...msg) {
  console.error(
    "[Server Error]",
    new Date().toISOString(),
    ...msg
  );
}

/* ==================================
   REQUEST ID
================================== */

app.use(
  (
    req,
    res,
    next
  ) => {
    req.id =
      crypto.randomUUID();

    res.setHeader(
      "X-Request-ID",
      req.id
    );

    next();
  }
);

/* ==================================
   RATE LIMIT
   Shared apiRateLimit is mounted inside each router module under /api
   so static analysis and standalone router mounts both enforce limits.
================================== */

/* ==================================
   LOGGER
================================== */

app.use(
  (
    req,
    res,
    next
  ) => {
    const start =
      Date.now();

    res.on(
      "finish",
      () => {
        log(
          req.method,
          req.path, // Exclude query strings, which may contain customer or search data.
          res.statusCode,
          `${Date.now() - start}ms`,
          req.id
        );
      }
    );

    next();
  }
);

/* ==================================
   STATIC
================================== */

app.use("/uploads", uploadsRateLimit, auth, createUploadStaticMiddleware(UPLOADS));

/* ==================================
   HEALTH
================================== */

app.get(
  "/",
  (
    req,
    res
  ) => {
    res.json({
      success: true,
      app:
        "Magic Eye ERP API"
    });
  }
);

app.get(
  "/health",
  (
    req,
    res
  ) => {
    try {
      db.get(
        "SELECT 1"
      );

      res.json({
        success: true,
        db: "ok",
        uptime:
          Math.floor(
            process.uptime()
          ),
        env:
          NODE_ENV
      });
    } catch {
      res.status(
        500
      ).json({
        success: false,
        message:
          "Health check failed"
      });
    }
  }
);

/* ==================================
   SOCKET
================================== */

const io =
  new Server(
    server,
    {
      cors: {
        origin:
          CLIENT_URLS,
        credentials:
          true
      },

      transports: [
        "websocket",
        "polling"
      ],

      pingTimeout:
        60000,

      pingInterval:
        25000
    }
  );

app.set(
  "io",
  io
);

io.use(
  (
    socket,
    next
  ) => {
    try {
      const authToken =
        socket.handshake.auth?.token;

      const cookieHeader =
        socket.handshake.headers.cookie || "";

      const cookieToken = cookieHeader
        .split(";")
        .map((part) => part.trim())
        .find((part) => part.startsWith("token="))
        ?.slice("token=".length);

      const token =
        authToken ||
        (cookieToken ? decodeURIComponent(cookieToken) : null);

      if (!token) {
        return next(new Error("Unauthorized"));
      }

      const decoded =
        jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });

      if (!Number.isFinite(decoded.exp) || !Number.isFinite(decoded.iat)) {
        return next(new Error("Unauthorized"));
      }

      const userId =
        decoded.id || decoded.userId;

      if (!userId) {
        return next(new Error("Unauthorized"));
      }

      let targetDb = db;
      let tenantId = null;

      if (process.env.SAAS_MODE === "true") {
        if (!decoded.tenant_id) {
          return next(new Error("Unauthorized"));
        }
        const cp = getControlPlaneDb();
        const tenant = cp.get(
          "SELECT * FROM saas_tenants WHERE id=? AND status='active' LIMIT 1",
          [decoded.tenant_id]
        );
        if (!tenant) {
          return next(new Error("Unauthorized"));
        }
        tenantId = tenant.id;
        targetDb = getTenantDb(tenant);
      }

      const user = targetDb.get(
        `
        SELECT id, username, role, branch_id, is_active, token_version
        FROM users
        WHERE id=?
        LIMIT 1
        `,
        [userId]
      );

      if (
        !user ||
        Number(user.is_active) !== 1 ||
        !Number.isInteger(decoded.token_version) ||
        decoded.token_version !== Number(user.token_version || 0)
      ) {
        return next(new Error("Unauthorized"));
      }

      const branchId = resolveSocketBranch(
        targetDb,
        user,
        socket.handshake.auth?.branchId
      );

      socket.user = {
        id: user.id,
        username: user.username,
        role: user.role,
        branch_id: user.branch_id
      };
      socket.data.branchId = branchId;
      socket.data.tenantId = tenantId;

      return next();
    } catch {
      return next(new Error("Unauthorized"));
    }
  }
);

io.on(
  "connection",
  (
    socket
  ) => {
    socket.join(branchRoom(socket.data.branchId, socket.data.tenantId));

    log(
      "Socket:",
      socket.id,
      "Branch:",
      socket.data.branchId
    );

    socket.on(
      "disconnect",
      () =>
        log(
          "Disconnected:",
          socket.id
        )
    );
  }
);

/* ==================================
   SAAS MULTI-TENANT CONTEXT
================================== */

app.use("/api", apiRateLimit, resolveTenantContextMiddleware);

/* ==================================
   ROUTES
================================== */

function load(
  url,
  file
) {
  try {
    app.use(
      url,
      require(
        file
      )
    );

    log(
      "Loaded:",
      url
    );
  } catch (e) {
    error("Required route failed to load:", file, e.message);
    throw e;
  }
}

load(
  "/api/setup",
  "./routes/setupRoutes"
);

load(
  "/api/saas",
  "./routes/saasRoutes"
);

load(
  "/api/branches",
  "./routes/branchRoutes"
);

load(
  "/api/auth",
  "./routes/authRoutes"
);

load(
  "/api/products",
  "./routes/productRoutes"
);

load(
  "/api/stocktakes",
  "./routes/stocktakeRoutes"
);

load(
  "/api/accounting",
  "./routes/accountingRoutes"
);

load(
  "/api/treasury",
  "./routes/treasuryRoutes"
);

load(
  "/api/warehouses",
  "./routes/warehouseRoutes"
);

load(
  "/api/documents",
  "./routes/commercialDocumentRoutes"
);

load(
  "/api/subledgers",
  "./routes/subledgerRoutes"
);

load(
  "/api/finance-ops",
  "./routes/financeOpsRoutes"
);

load(
  "/api/manufacturing",
  "./routes/manufacturingRoutes"
);

load(
  "/api/sales",
  "./routes/salesRoutes"
);

load(
  "/api/purchases",
  "./routes/purchaseRoutes"
);

load(
  "/api/customers",
  "./routes/customerRoutes"
);

load(
  "/api/suppliers",
  "./routes/supplierRoutes"
);

load(
  "/api/users",
  "./routes/userRoutes"
);

load(
  "/api/installments",
  "./routes/installmentRoutes"
);

load(
  "/api/reports",
  "./routes/dashboardRoutes"
);

load(
  "/api/search",
  "./routes/searchRoutes"
);

load(
  "/api/system",
  "./routes/systemRoutes"
);

/* ==================================
   OPTIONAL SPA FRONTEND (CLOUD SAAS)
================================== */

if (process.env.SERVE_FRONTEND === "true") {
  const buildDir = path.resolve(__dirname, "..", "build");
  if (fs.existsSync(buildDir)) {
    app.use(express.static(buildDir));
    app.get(/^(?!\/api(?:\/|$)|\/uploads(?:\/|$)|\/health$).*/, apiRateLimit, (req, res) => {
      return res.sendFile(path.join(buildDir, "index.html"));
    });
  }
}

/* ==================================
   404
================================== */

app.use(
  (
    req,
    res
  ) => {
    res.status(
      404
    ).json({
      success: false,
      message:
        "Route Not Found"
    });
  }
);

/* ==================================
   ERROR
================================== */

app.use(
  (
    err,
    req,
    res,
    next
  ) => {
    error(
      req.id,
      err.message
    );

    res.status(
      500
    ).json({
      success: false,
      message:
        NODE_ENV ===
        "development"
          ? err.message
          : "Server Error",
      requestId:
        req.id
    });
  }
);

/* ==================================
   START
================================== */

const HOST =
  process.env.HOST ||
  (process.env.SAAS_MODE === "true" ? "0.0.0.0" : "127.0.0.1");

server.listen(
  PORT,
  HOST,
  () =>
    log(
      `Server On ${HOST}:${PORT}`
    )
);

/* ==================================
   SHUTDOWN
================================== */

function shutdown() {
  log(
    "Shutting down..."
  );

  try { closeAllTenantDbs(); } catch {}
  try { resetControlPlaneSingleton(); } catch {}

  server.close(
    () =>
      process.exit(
        0
      )
  );
}

process.on(
  "SIGINT",
  shutdown
);

process.on(
  "SIGTERM",
  shutdown
);
