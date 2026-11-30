"use strict";

const db = require("../db");
const { normalizeRole, isOwnerRole } = require("../utils/rolePolicy");

function parseBranchId(value) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : NaN;
}

/**
 * Resolve exactly one active branch for an authenticated request.
 *
 * Local roles are always bound to the branch stored on the authenticated user
 * record. Only owner/superadmin may select another active branch with
 * X-Branch-Id. This middleware never trusts a branch ID from the request body,
 * query string, or localStorage.
 */
function branchContext(req, res, next) {
  const role = normalizeRole(req.user?.role);
  if (!role) {
    return res.status(403).json({
      success: false,
      message: "Unsupported account role"
    });
  }

  const assignedBranchId = parseBranchId(req.user?.branch_id);
  const headerValue = req.headers?.["x-branch-id"];
  const headerWasSupplied = headerValue !== undefined;
  const requestedBranchId = parseBranchId(headerValue);

  if (headerWasSupplied && (!Number.isSafeInteger(requestedBranchId) || requestedBranchId <= 0)) {
    return res.status(400).json({
      success: false,
      message: "Invalid branch selection"
    });
  }

  let branchId = assignedBranchId;

  if (isOwnerRole(role)) {
    if (headerWasSupplied) branchId = requestedBranchId;
  } else if (headerWasSupplied && requestedBranchId !== assignedBranchId) {
    return res.status(403).json({
      success: false,
      message: "You cannot access another branch"
    });
  }

  if (!Number.isSafeInteger(branchId) || branchId <= 0) {
    return res.status(409).json({
      success: false,
      code: "BRANCH_CONTEXT_REQUIRED",
      message: "Your account is not assigned to an active branch"
    });
  }

  const branch = db.get(
    "SELECT id, code, name, is_active, is_default FROM branches WHERE id=? AND is_active=1 LIMIT 1",
    [branchId]
  );

  if (!branch) {
    return res.status(409).json({
      success: false,
      code: "BRANCH_CONTEXT_REQUIRED",
      message: "Your assigned or selected branch is inactive or requires setup"
    });
  }

  req.branchId = branch.id;
  req.branch = branch;
  req.canAccessAllBranches = isOwnerRole(role);
  return next();
}

module.exports = branchContext;
module.exports.parseBranchId = parseBranchId;
