module.exports = function adminMiddleware(
  req,
  res,
  next
) {
  try {
    /* ===============================
       AUTH CHECK
    =============================== */

    const user = req.user || {};

    const userId =
      user.id ||
      user.userId ||
      user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized"
      });
    }

    /* ===============================
       ROLE CHECK
    =============================== */

    const role = String(
      user.role || ""
    )
      .trim()
      .toLowerCase();

    const ADMIN_ROLES = [
      "admin",
      "owner",
      "superadmin",
      "manager"
    ];

    const FULL_ADMIN_ROLES = [
      "admin",
      "owner",
      "superadmin"
    ];

    if (
      !ADMIN_ROLES.includes(role)
    ) {
      return res.status(403).json({
        success: false,
        message: "Access denied"
      });
    }

    /* ===============================
       FLAGS
    =============================== */

    req.userId = userId;
    req.userRole = role;

    req.isAdmin =
      FULL_ADMIN_ROLES.includes(
        role
      );

    req.isManager =
      role === "manager";

    /* ===============================
       NEXT
    =============================== */

    return next();
  } catch (err) {
    console.error(
      "admin middleware error:",
      err
    );

    return res.status(500).json({
      success: false,
      message:
        "Permission check failed"
    });
  }
};