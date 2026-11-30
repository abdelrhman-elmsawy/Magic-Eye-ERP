const {
  canAccessPage,
  canAccessResource
} = require("../utils/rolePolicy");

function deny(res) {
  return res.status(403).json({
    success: false,
    message: "Access denied"
  });
}

function requireResource(resource) {
  return (req, res, next) => (
    canAccessResource(req.user?.role, resource)
      ? next()
      : deny(res)
  );
}

function requirePage(page) {
  return (req, res, next) => (
    canAccessPage(req.user?.role, page)
      ? next()
      : deny(res)
  );
}

module.exports = { requireResource, requirePage };
