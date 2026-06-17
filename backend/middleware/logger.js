const fs = require("fs");
const path = require("path");

const LOG_DIR = path.join(
  __dirname,
  "..",
  "logs"
);

const LOG_FILE = path.join(
  LOG_DIR,
  "access.log"
);

if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, {
    recursive: true
  });
}

function writeLog(text) {
  fs.appendFile(
    LOG_FILE,
    text + "\n",
    () => {}
  );
}

module.exports = function (
  req,
  res,
  next
) {
  const start =
    Date.now();

  const startedAt =
    new Date().toISOString();

  const ip = (
    req.headers[
      "x-forwarded-for"
    ] ||
    req.socket
      ?.remoteAddress ||
    req.ip ||
    "unknown"
  )
    .toString()
    .split(",")[0]
    .trim();

  const agent =
    req.headers[
      "user-agent"
    ] || "-";

  const route =
    req.path ||
    req.originalUrl;

  function done() {
    const ms =
      Date.now() -
      start;

    const line =
      `[${startedAt}] ` +
      `[${req.id || "N/A"}] ` +
      `${req.method} ` +
      `${route} ` +
      `${res.statusCode} ` +
      `${ms}ms ` +
      `${ip} ` +
      `"${agent}"`;

    if (
      res.statusCode >= 500
    ) {
      console.error(line);
    } else if (
      res.statusCode >= 400
    ) {
      console.warn(line);
    } else {
      console.log(line);
    }

    writeLog(line);
  }

  res.on("finish", done);
  res.on("close", done);

  next();
};