"use strict";

const { normalizeRole, isOwnerRole } = require("./rolePolicy");

function parseBranchId(value) {
  if (value === undefined || value === null || value === "") return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : NaN;
}

function resolveSocketBranch(db, user, requestedBranchValue) {
  const role = normalizeRole(user?.role);
  if (!role) throw new Error("Unsupported account role");

  const assignedBranchId = parseBranchId(user?.branch_id);
  const hasRequestedBranch = requestedBranchValue !== undefined &&
    requestedBranchValue !== null &&
    requestedBranchValue !== "";
  const requestedBranchId = hasRequestedBranch
    ? parseBranchId(requestedBranchValue)
    : null;

  if (hasRequestedBranch && (!Number.isSafeInteger(requestedBranchId) || requestedBranchId <= 0)) {
    throw new Error("Invalid branch selection");
  }

  let branchId = assignedBranchId;
  if (isOwnerRole(role)) {
    if (hasRequestedBranch) branchId = requestedBranchId;
  } else if (hasRequestedBranch && requestedBranchId !== assignedBranchId) {
    throw new Error("You cannot subscribe to another branch");
  }

  if (!Number.isSafeInteger(branchId) || branchId <= 0) {
    throw new Error("An active branch assignment is required");
  }

  const branch = db.get(
    "SELECT id FROM branches WHERE id=? AND is_active=1 LIMIT 1",
    [branchId]
  );
  if (!branch) throw new Error("The selected branch is inactive or unavailable");

  return Number(branch.id);
}

function branchRoom(branchId, tenantId = null) {
  const id = parseBranchId(branchId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid branch room");
  }
  const cleanTenant = tenantId ? String(tenantId).trim() : "";
  return cleanTenant ? `tenant:${cleanTenant}:branch:${id}` : "branch:" + id;
}

function emitToBranch(io, branchId, event, tenantId = null) {
  if (!io || typeof io.to !== "function" || !event) return false;
  try {
    let resolvedTenantId = tenantId;
    if (!resolvedTenantId) {
      try {
        const db = require("../db");
        resolvedTenantId = db.tenantDbStore?.getStore()?.tenant?.id || null;
      } catch {}
    }
    io.to(branchRoom(branchId, resolvedTenantId)).emit(String(event));
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  parseBranchId,
  resolveSocketBranch,
  branchRoom,
  emitToBranch
};
