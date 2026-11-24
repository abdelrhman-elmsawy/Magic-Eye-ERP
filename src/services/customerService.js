import api from "../api";
import { clean } from "../utils/strings";
/* =====================================
   CONFIG
===================================== */

const BASE =
  "/customers";

/* =====================================
   HELPERS
===================================== */

function normalizeId(id) {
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
    "Customer request failed"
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

    address: clean(
      data.address
    )
  };

  if (
    !payload.name
  ) {
    throw new Error(
      "Customer name is required"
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

export async function getCustomers(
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
    "Failed loading customers"
  );
}

/* =====================================
   GET ONE
===================================== */

export async function getCustomer(
  id
) {
  return request(
    () =>
      api.get(
        `${BASE}/${normalizeId(
          id
        )}`
      ),
    "Failed loading customer"
  );
}

/* =====================================
   ADD
===================================== */

export async function addCustomer(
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
    "Failed creating customer"
  );
}

/* =====================================
   UPDATE
===================================== */

export async function updateCustomer(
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
    "Failed updating customer"
  );
}

/* =====================================
   DELETE
===================================== */

export async function deleteCustomer(
  id
) {
  return request(
    () =>
      api.delete(
        `${BASE}/${normalizeId(
          id
        )}`
      ),
    "Failed deleting customer"
  );
}

/* =====================================
   SEARCH
===================================== */

export async function searchCustomers(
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
    "Customer search failed"
  );
}

/* =====================================
   HISTORY RECONCILIATION
===================================== */

export async function getUnlinkedCustomerHistory() {
  return request(
    () => api.get(`${BASE}/history/unlinked`),
    "Failed loading unlinked customer history"
  );
}

export async function linkCustomerHistory(data) {
  return request(
    () => api.post(`${BASE}/history/link`, {
      source: data.source,
      record_id: Number(data.record_id),
      customer_id: Number(data.customer_id)
    }),
    "Failed linking customer history"
  );
}

/* =====================================
   DEFAULT EXPORT
===================================== */

export default {
  getCustomers,
  getCustomer,
  addCustomer,
  updateCustomer,
  deleteCustomer,
  searchCustomers,
  getUnlinkedCustomerHistory,
  linkCustomerHistory
};