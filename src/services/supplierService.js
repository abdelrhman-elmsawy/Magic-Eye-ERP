import api from "../api";

/* =====================================
   CONFIG
===================================== */

const BASE =
  "/suppliers";

import { clean } from "../utils/strings"; // Centralized clean utility
import { num } from "../utils/numbers"; // Centralized num utility

/* =====================================
   CONFIG
===================================== */

const BASE =
  "/suppliers";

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
    "Supplier request failed"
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

function payloadOf(
  data = {}
) {
  const payload = {
    name: clean(
      data.name
    ),

    phone: clean(
      data.phone
    ),

    company: clean(
      data.company
    ),

    address: clean(
      data.address
    )
  };

  if (
    !payload.name
  ) {
    throw new Error(
      "Supplier name is required"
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

export async function getSuppliers(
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
    "Failed loading suppliers"
  );
}

/* =====================================
   GET ONE
===================================== */

export async function getSupplier(
  id
) {
  return request(
    () =>
      api.get(
        `${BASE}/${normalizeId(
          id
        )}`
      ),
    "Failed loading supplier"
  );
}

/* =====================================
   ADD
===================================== */

export async function addSupplier(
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
    "Failed creating supplier"
  );
}

/* =====================================
   UPDATE
===================================== */

export async function updateSupplier(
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
          data
        )
      ),
    "Failed updating supplier"
  );
}

/* =====================================
   DELETE
===================================== */

export async function deleteSupplier(
  id
) {
  return request(
    () =>
      api.delete(
        `${BASE}/${normalizeId(
          id
        )}`
      ),
    "Failed deleting supplier"
  );
}

/* =====================================
   SEARCH
===================================== */

export async function searchSuppliers(
  q = ""
) {
  return request(
    () =>
      api.get(
        BASE,
        {
          params: {
            q: clean(
              q
            )
          }
        }
      ),
    "Supplier search failed"
  );
}

/* =====================================
   STATS
===================================== */

export async function getSupplierStats(
  id
) {
  return request(
    () =>
      api.get(
        `${BASE}/${normalizeId(
          id
        )}/stats`
      ),
    "Failed loading supplier stats"
  );
}

/* =====================================
   DEFAULT EXPORT
===================================== */

export default {
  getSuppliers,
  getSupplier,
  addSupplier,
  updateSupplier,
  deleteSupplier,
  searchSuppliers,
  getSupplierStats
};
