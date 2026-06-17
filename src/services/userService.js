import api from "../api";

/* =====================================
   CONFIG
===================================== */

const BASE =
  "/users";

const ALLOWED_ROLES = [
  "admin",
  "manager",
  "cashier",
  "storekeeper",
  "accountant",
  "staff"
];

import { clean } from "../utils/strings"; // Centralized clean utility
import { num } from "../utils/numbers"; // Centralized num utility

/* =====================================
   CONFIG
===================================== */

const BASE =
  "/users";

const ALLOWED_ROLES = [
  "admin",
  "manager",
  "cashier",
  "storekeeper",
  "accountant",
  "staff"
];

/* =====================================
   HELPERS
===================================== */

// clean and num are now imported

function normalizeId(
  id
) {
  return encodeURIComponent(
    String(id || "")
  );
}

function extract(
  res
) {
  return (
    res?.data?.data ??
    res?.data ??
    null
  );
}

function errorMessage(
  error,
  fallback =
    "User request failed"
) {
  return (
    error?.response
      ?.data
      ?.message ||
    error?.message ||
    fallback
  );
}

function throwError(
  error,
  fallback
) {
  throw new Error(
    errorMessage(
      error,
      fallback
    )
  );
}

function validateRole(
  role
) {
  const safe =
    clean(role)
      .toLowerCase();

  if (
    !ALLOWED_ROLES.includes(
      safe
    )
  ) {
    throw new Error(
      "Invalid role"
    );
  }

  return safe;
}

function payloadOf(
  data = {},
  isUpdate = false
) {
  const payload = {
    username:
      clean(
        data.username
      ),

    role:
      validateRole(
        data.role ||
          "staff"
      ),

    is_active:
      Boolean(
        data.is_active
      )
  };

  /* IMPORTANT:
     never trim passwords
  */

  if (
    data.password !==
      undefined &&
    data.password !==
      null &&
    String(
      data.password
    ).length > 0
  ) {
    payload.password =
      String(
        data.password
      );
  }

  if (
    !isUpdate &&
    !payload.password
  ) {
    throw new Error(
      "Password is required"
    );
  }

  if (
    !payload.username
  ) {
    throw new Error(
      "Username is required"
    );
  }

  return payload;
}

/* =====================================
   REQUEST WRAPPER
===================================== */

async function request(
  fn,
  fallback
) {
  try {
    const res =
      await fn();

    return extract(
      res
    );
  } catch (
    error
  ) {
    throwError(
      error,
      fallback
    );
  }
}

/* =====================================
   GET ALL
===================================== */

export async function getUsers(
  params = {}
) {
  return request(
    () =>
      api.get(
        BASE,
        {
          params
        }
      ),
    "Failed loading users"
  );
}

/* =====================================
   GET ONE
===================================== */

export async function getUser(
  id
) {
  return request(
    () =>
      api.get(
        `${BASE}/${normalizeId(
          id
        )}`
      ),
    "Failed loading user"
  );
}

/* =====================================
   ADD
===================================== */

export async function addUser(
  data
) {
  return request(
    () =>
      api.post(
        BASE,
        payloadOf(
          data
        )
      ),
    "Failed creating user"
  );
}

/* =====================================
   UPDATE USER
===================================== */

export async function updateUser(
  id,
  data
) {
  return request(
    () =>
      api.put(
        `${BASE}/${normalizeId(
          id
        )}`,
        payloadOf(
          data,
          true
        )
      ),
    "Failed updating user"
  );
}

/* =====================================
   UPDATE ROLE
===================================== */

export async function updateRole(
  id,
  role
) {
  return request(
    () =>
      api.put(
        `${BASE}/${normalizeId(
          id
        )}`,
        {
          role:
            validateRole(
              role
            )
        }
      ),
    "Failed updating role"
  );
}

/* =====================================
   TOGGLE STATUS
===================================== */

export async function toggleUserStatus(
  id,
  is_active
) {
  return request(
    () =>
      api.put(
        `${BASE}/${normalizeId(
          id
        )}`,
        {
          is_active:
            Boolean(
              is_active
            )
        }
      ),
    "Failed updating status"
  );
}

/* =====================================
   RESET PASSWORD
===================================== */

export async function resetPassword(
  id,
  password
) {
  if (
    !password
  ) {
    throw new Error(
      "Password required"
    );
  }

  return request(
    () =>
      api.put(
        `${BASE}/${normalizeId(
          id
        )}`,
        {
          password:
            String(
              password
            )
        }
      ),
    "Failed resetting password"
  );
}

/* =====================================
   DELETE
===================================== */

export async function deleteUser(
  id
) {
  return request(
    () =>
      api.delete(
        `${BASE}/${normalizeId(
          id
        )}`
      ),
    "Failed deleting user"
  );
}

/* =====================================
   DEFAULT EXPORT
===================================== */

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
