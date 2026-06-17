module.exports = function authorize(
  ...roles
) {
  const allowedRoles = roles
    .flat()
    .map((r) =>
      String(r)
        .trim()
        .toLowerCase()
    )
    .filter(Boolean);

  return (
    req,
    res,
    next
  ) => {
    try {
      const user = req.user;

      if (!user) {
        return res.status(401).json({
          success: false,
          message:
            "Unauthorized"
        });
      }

      const userRole = String(
        user.role || ""
      )
        .trim()
        .toLowerCase();

      /* allow all authenticated users */
      if (
        allowedRoles.includes("*") ||
        allowedRoles.length === 0
      ) {
        return next();
      }

      /* superadmin bypass */
      if (
        userRole ===
        "superadmin"
      ) {
        return next();
      }

      if (
        !allowedRoles.includes(
          userRole
        )
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Forbidden"
        });
      }

      return next();
    } catch (error) {
      console.error(
        "Authorize Error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Authorization error"
      });
    }
  };
};