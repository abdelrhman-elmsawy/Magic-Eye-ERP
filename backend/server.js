const path = require("path");

require("dotenv").config({
  path: path.join(__dirname, ".env")
});

const express = require("express");
const http = require("http");
const fs = require("fs");
const crypto = require("crypto");

const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const rateLimit = require("express-rate-limit");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");

const { Server } = require("socket.io");

const db = require("./db");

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

if (!process.env.JWT_SECRET) {
  throw new Error(
    "JWT_SECRET environment variable is required"
  );
}

const JWT_SECRET =
  process.env.JWT_SECRET;

const CLIENT_URLS = (
  process.env.CLIENT_URLS ||
  process.env.CLIENT_URL ||
  "http://localhost:3000"
)
  .split(",")
  .map((x) => x.trim())
  .filter(Boolean);

/* ==================================
   DIRS
================================== */

const ROOT = __dirname;

const LOGS =
  path.join(ROOT, "logs");

const UPLOADS =
  path.join(
    ROOT,
    "uploads"
  );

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

app.use(
  helmet({
    crossOriginResourcePolicy:false,

    contentSecurityPolicy:{
      directives:{
        defaultSrc:["'self'"],

        scriptSrc:[
          "'self'",
          "'unsafe-inline'"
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
          ...CLIENT_URLS
        ]
      }
    }
  })
);

app.use(
  cors({
    origin(
      origin,
      cb
    ) {
      if (
        !origin ||
        CLIENT_URLS.includes(
          origin
        )
      ) {
        return cb(
          null,
          true
        );
      }

      return cb(
        new Error(
          "CORS blocked"
        )
      );
    },
    credentials: true
  })
);

app.use(
  compression()
);

app.use(
  express.json({
    limit: "15mb"
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "15mb"
  })
);

/* ==================================
   COOKIE PARSER
================================== */

app.use(
  cookieParser()
);

/* ==================================
   HELPERS
================================== */

function writeLog(
  line
) {
  fs.appendFile(
    path.join(
      LOGS,
      "server.log"
    ),
    line,
    () => {}
  );
}

function log(
  ...msg
) {
  const line =
    `[${new Date().toISOString()}] ${msg.join(" ")}\n`;

  console.log(...msg);

  writeLog(line);
}

function error(
  ...msg
) {
  const line =
    `[${new Date().toISOString()}] ERROR ${msg.join(" ")}\n`;

  console.error(...msg);

  writeLog(line);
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
================================== */

const limiter =
  rateLimit({
    windowMs:
      15 *
      60 *
      1000,

    max:
      NODE_ENV ===
      "production"
        ? Number(
            process.env
              .RATE_LIMIT_MAX
          ) || 1500
        : 999999,

    standardHeaders:
      true,

    legacyHeaders:
      false,

    message: {
      success: false,
      message:
        "Too many requests"
    },

    skip:
      (req) =>
        req.method ===
        "OPTIONS"
  });

app.use(
  "/api",
  limiter
);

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
          req.originalUrl,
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

app.use(
  "/uploads",
  express.static(
    UPLOADS
  )
);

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
      const token =
        socket
          .handshake
          .auth
          ?.token;

      if (
        !token
      ) {
        return next();
      }

      const user =
        jwt.verify(
          token,
          JWT_SECRET
        );

      socket.user =
        user;

      next();
    } catch {
      next(
        new Error(
          "Unauthorized"
        )
      );
    }
  }
);

io.on(
  "connection",
  (
    socket
  ) => {
    log(
      "Socket:",
      socket.id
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
  } catch (
    e
  ) {
    error(
      "Route Error:",
      file,
      e.message
    );
  }
}

load(
  "/api/auth",
  "./routes/authRoutes"
);

load(
  "/api/products",
  "./routes/productRoutes"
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

server.listen(
  PORT,
  () =>
    log(
      `Server On ${PORT}`
    )
);

/* ==================================
   SHUTDOWN
================================== */

function shutdown() {
  log(
    "Shutting down..."
  );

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
