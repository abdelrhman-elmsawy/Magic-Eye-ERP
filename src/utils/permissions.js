import rolePolicy from "../../shared/rolePolicy.json";

const definitions = rolePolicy.roles;
const byId = Object.freeze(
  Object.fromEntries(definitions.map((role) => [role.id, role]))
);

function normalize(value) {
  return String(value || "").trim().toLowerCase();
}

export const roleIds = Object.freeze(definitions.map((role) => role.id));
export const ownerRoleIds = Object.freeze([...rolePolicy.ownerControlledRoles]);
const ownerOnlyPages = new Set(rolePolicy.ownerOnlyPages || []);
export const roleLabels = Object.freeze(
  Object.fromEntries(definitions.map((role) => [role.id, role.label]))
);

export const permissions = Object.freeze(
  Object.fromEntries(
    definitions.map((role) => [role.id, Object.freeze([...role.pages])])
  )
);

export const resourcePermissions = Object.freeze(
  Object.fromEntries(
    definitions.map((role) => [role.id, Object.freeze([...role.resources])])
  )
);

export function canAccess(role, page) {
  const normalizedRole = normalize(role);
  const allowed = permissions[normalizedRole] || [];
  const key = normalize(page);
  if (ownerOnlyPages.has(key) && !ownerRoleIds.includes(normalizedRole)) return false;
  return allowed.includes("*") || allowed.includes(key);
}

export function canAccessResource(role, resource) {
  const allowed = resourcePermissions[normalize(role)] || [];
  const key = normalize(resource);
  return allowed.includes("*") || allowed.includes(key);
}

export function isAdmin(role) {
  return byId[normalize(role)]?.fullAdmin === true;
}

export function isOperationsAdmin(role) {
  return byId[normalize(role)]?.operationsAdmin === true;
}

export function canViewFinancialDetails(role) {
  return byId[normalize(role)]?.canViewFinancialDetails === true;
}

export function getAllowedPages(role) {
  return [...(permissions[normalize(role)] || [])];
}

const HOME_PAGE_ORDER = [
  "dashboard",
  "reports",
  "products",
  "sales",
  "purchases",
  "customers",
  "suppliers",
  "users",
  "installments",
  "alerts",
  "accounting",
  "documents",
  "warehouses",
  "finance-ops",
  "manufacturing",
  "branches",
  "settings",
  "preferences"
];

export function getHomePage(role) {
  const first = HOME_PAGE_ORDER.find((page) => canAccess(role, page));
  return first ? `/${first}` : "/dashboard";
}

export function hasAnyAccess(role, pages = []) {
  return pages.some((page) => canAccess(role, page));
}

export function hasAllAccess(role, pages = []) {
  return pages.every((page) => canAccess(role, page));
}

export function roleExists(role) {
  return Boolean(byId[normalize(role)]);
}

export default {
  permissions,
  resourcePermissions,
  roleIds,
  ownerRoleIds,
  roleLabels,
  canAccess,
  canAccessResource,
  isAdmin,
  isOperationsAdmin,
  canViewFinancialDetails,
  getAllowedPages,
  getHomePage,
  hasAnyAccess,
  hasAllAccess,
  roleExists
};
