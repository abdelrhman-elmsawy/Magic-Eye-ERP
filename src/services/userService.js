import api from "../api";
import { clean } from "../utils/strings";

const BASE = "/users";
const ALLOWED_ROLES = [
  "admin",
  "owner",
  "superadmin",
  "manager",
  "cashier",
  "storekeeper",
  "accountant",
  "staff"
];

function normalizeId(id) {
  if (!Number.isSafeInteger(Number(id)) || Number(id) <= 0) {
    throw new Error("Invalid user ID");
  }
  return encodeURIComponent(String(id));
}

function extract(response) {
  return response?.data?.data ?? response?.data ?? null;
}

function errorMessage(error, fallback = "User request failed") {
  return error?.response?.data?.message || error?.message || fallback;
}

function throwError(error, fallback) {
  throw new Error(errorMessage(error, fallback));
}

function validateRole(role) {
  const safe = clean(role).toLowerCase();
  if (!ALLOWED_ROLES.includes(safe)) {
    throw new Error("Invalid role");
  }
  return safe;
}

function normalizeActiveStatus(value) {
  if (value === true || value === 1 || value === "1") return 1;
  if (value === false || value === 0 || value === "0") return 0;
  if (typeof value === "string") {
    const normalized = value.trim();
    if (normalized === "1") return 1;
    if (normalized === "0") return 0;
  }
  throw new Error("Active status must be true, false, 0, or 1");
}

function payloadOf(data = {}, isUpdate = false) {
  const payload = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(data, key);

  if (has("username") || !isUpdate) {
    payload.username = clean(data.username);
    if (!payload.username) throw new Error("Username is required");
  }

  if (has("role") || !isUpdate) {
    payload.role = validateRole(has("role") ? data.role : "staff");
  }

  // Partial updates must not turn an omitted status into false.
  if (has("is_active")) {
    payload.is_active = normalizeActiveStatus(data.is_active);
  }

  // Passwords are secrets, not display text: preserve whitespace exactly.
  if (data.password !== undefined && data.password !== null && String(data.password).length > 0) {
    payload.password = String(data.password);
  }

  if (!isUpdate && !payload.password) {
    throw new Error("Password is required");
  }

  return payload;
}

async function request(fn, fallback) {
  try {
    const response = await fn();
    return extract(response);
  } catch (error) {
    throwError(error, fallback);
  }
}

export async function getUsers(params = {}) {
  return request(() => api.get(BASE, { params }), "Failed loading users");
}

export async function getUser(id) {
  return request(() => api.get(`${BASE}/${normalizeId(id)}`), "Failed loading user");
}

export async function addUser(data) {
  return request(() => api.post(BASE, payloadOf(data)), "Failed creating user");
}

export async function updateUser(id, data) {
  return request(
    () => api.put(`${BASE}/${normalizeId(id)}`, payloadOf(data, true)),
    "Failed updating user"
  );
}

export async function updateRole(id, role) {
  return request(
    () => api.put(`${BASE}/${normalizeId(id)}`, { role: validateRole(role) }),
    "Failed updating role"
  );
}

export async function toggleUserStatus(id, is_active) {
  return request(
    () => api.put(`${BASE}/${normalizeId(id)}`, { is_active: normalizeActiveStatus(is_active) }),
    "Failed updating status"
  );
}

export async function resetPassword(id, password) {
  if (password === undefined || password === null || String(password).length === 0) {
    throw new Error("Password required");
  }
  return request(
    () => api.put(`${BASE}/${normalizeId(id)}/password`, { password: String(password) }),
    "Failed resetting password"
  );
}

export async function deleteUser(id) {
  return request(() => api.delete(`${BASE}/${normalizeId(id)}`), "Failed deleting user");
}

export default {
  getUsers,
  getUser,
  addUser,
  updateUser,
  updateRole,
  toggleUserStatus,
  resetPassword,
  deleteUser
};
