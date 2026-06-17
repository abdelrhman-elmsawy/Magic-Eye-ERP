module.exports = function errorHandler(
  err,
  req,
  res,
  next
) {
  if (res.headersSent) {
    return next(err);
  }

  const now =
    new Date().toISOString();

  const isProd =
    process.env.NODE_ENV ===
    "production";

  let status = Number(
    err?.status ||
      err?.statusCode ||
      500
  );

  if (
    status < 100 ||
    status > 599
  ) {
    status = 500;
  }

  let message =
    err?.message ||
    "Server Error";

  /* ===============================
     COMMON DB ERRORS
  =============================== */

  if (
    /unique/i.test(message)
  ) {
    status = 400;
    message =
      "Duplicate data not allowed";
  }

  if (
    /not null/i.test(message)
  ) {
    status = 400;
    message =
      "Required fields missing";
  }

  if (
    /foreign key/i.test(
      message
    )
  ) {
    status = 400;
    message =
      "Related data not found";
  }

  if (
    status >= 500 &&
    isProd
  ) {
    message =
      "Internal Server Error";
  }

  /* ===============================
     LOG ERROR
  =============================== */

  console.error(
    "\n[ERROR]",
    now,
    "\nID:",
    req.id || "N/A",
    "\nRoute:",
    req.method,
    req.originalUrl,
    "\nStatus:",
    status,
    "\nMessage:",
    err?.message,
    "\nStack:",
    err?.stack,
    "\n"
  );

  /* ===============================
     RESPONSE
  =============================== */

  return res
    .status(status)
    .json({
      success: false,
      message,
      time: now,
      requestId:
        req.id || null,

      ...(!isProd && {
        stack:
          err?.stack ||
          null
      })
    });
};