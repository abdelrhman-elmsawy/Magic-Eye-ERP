"use strict";

const policy = require("../../shared/rolePolicy.json");
const roleById = Object.freeze(
  Object.fromEntries(policy.roles.map((role) => [role.id, Object.freeze(role)]))
);

function normalizeRole(value) {
  const role = String(value ?? "").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(roleById, role) ? role : null;
}

function getRoleDefinition(value) {
  const role = normalizeRole(value);
  return role ? roleById[role] : null;
}

function canAccessPage(role, page) {
  const definition = getRoleDefinition(role);
  if (!definition) return false;
  const key = String(page || "").trim().toLowerCase();
  if ((policy.ownerOnlyPages || []).includes(key) && !isOwnerRole(role)) return false;
  return definition.pages.includes("*") || definition.pages.includes(key);
}

function canAccessResource(role, resource) {
  const definition = getRoleDefinition(role);
  if (!definition) return false;
  return definition.resources.includes("*") || definition.resources.includes(String(resource || "").trim().toLowerCase());
}

function isFullAdminRole(role) {
  return getRoleDefinition(role)?.fullAdmin === true;
}

function isOperationsAdminRole(role) {
  return getRoleDefinition(role)?.operationsAdmin === true;
}

function isOwnerRole(role) {
  const normalized = normalizeRole(role);
  return Boolean(normalized && policy.ownerControlledRoles.includes(normalized));
}

function canViewFinancialDetails(role) {
  return getRoleDefinition(role)?.canViewFinancialDetails === true;
}

module.exports = {
  policy,
  roleById,
  normalizeRole,
  getRoleDefinition,
  canAccessPage,
  canAccessResource,
  isFullAdminRole,
  isOperationsAdminRole,
  isOwnerRole,
  canViewFinancialDetails
};
