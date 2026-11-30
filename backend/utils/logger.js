const db =
  require("../db");

/* =======================================
   HELPERS
======================================= */

function cleanText(v) {
  if (
    v === null ||
    v === undefined
  ) {
    return "";
  }

  if (
    typeof v ===
    "object"
  ) {
    try {
      return JSON.stringify(
        v
      );
    } catch {
      return String(v);
    }
  }

  return String(v)
    .trim()
    .slice(0, 1000);
}

function cleanIp(ip) {
  return String(
    ip || ""
  )
    .split(",")[0]
    .trim()
    .slice(0, 100);
}

/* =======================================
   MAIN
======================================= */

function logActivity(
  user,
  action,
  details = "",
  ip = "",
  branchId = null
) {
  try {
    const userId =
      user?.id || null;

    const username =
      cleanText(
        user?.username ||
          "Unknown"
      );

    const act =
      cleanText(
        action ||
          "UNKNOWN_ACTION"
      );

    const det =
      cleanText(
        details
      );

    const addr =
      cleanIp(ip);

    db.run(
      `
      INSERT INTO logs
      (
        user_id,
        username,
        action,
        details,
        ip_address,
        branch_id
      )
      VALUES (?, ?, ?, ?, ?, ?)
      `,
      [
        userId,
        username,
        act,
        det,
        addr,
        branchId
      ]
    );
  } catch (err) {
    console.error(
      "Log Error:",
      err.message
    );
  }
}

module.exports =
  logActivity;