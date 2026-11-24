module.exports = function fullAdminMiddleware(req, res, next) {
  const user = req.user || {};
  const userId = user.id || user.userId || user._id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized"
    });
  }

  const role = String(user.role || "")
    .trim()
    .toLowerCase();

  if (!["admin", "owner", "superadmin"].includes(role)) {
    return res.status(403).json({
      success: false,
      message: "Access denied"
    });
  }

  req.userId = userId;
  req.userRole = role;
  req.isAdmin = true;

  return next();
};
