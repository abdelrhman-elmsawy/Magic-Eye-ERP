import api from "../api";

/* =====================================
   CONFIG
===================================== */

const BASE =
  "/purchases";

import { clean } from "../utils/strings"; // Centralized clean utility
import { num } from "../utils/numbers"; // Centralized num utility

/* =====================================
   CONFIG
===================================== */

const BASE =
  "/purchases";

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
    "Purchase request failed"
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

/* =====================================
   PAYLOAD
===================================== */

function payloadOf(
  data = {}
) {
  const quantity =
    num(
      data.quantity
    );

  const costPrice =
    num(
      data.cost_price ??
      data.unit_price
    );

  const sellPrice =
    num(
      data.price
    );

  const productName =
    clean(
      data.product_name
    );

  if (
    !productName
  ) {
    throw new Error(
      "Product name is required"
    );
  }

  if (
    quantity <= 0
  ) {
    throw new Error(
      "Quantity must be greater than zero"
    );
  }

  if (
    costPrice < 0
  ) {
    throw new Error(
      "Invalid cost price"
    );
  }

  if (
    sellPrice < 0
  ) {
    throw new Error(
      "Invalid sell price"
    );
  }

  return {
    supplier_id:
      num(
        data.supplier_id
      ) || null,

    product_name:
      productName,

    quantity,

    cost_price:
      costPrice,

    unit_price:
      costPrice,

    price:
      sellPrice,

    total:
      quantity *
      costPrice
  };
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

export async function getPurchases(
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
    "Failed loading purchases"
  );
}

/* =====================================
   TODAY
===================================== */

export async function getTodayPurchases() {
  return request(
    () =>
      api.get(
        `${BASE}/today`
      ),
    "Failed loading today's purchases"
  );
}

/* =====================================
   ADD
===================================== */

export async function addPurchase(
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
    "Failed creating purchase"
  );
}

/* =====================================
   UPDATE
===================================== */

export async function updatePurchase(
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
    "Failed updating purchase"
  );
}

/* =====================================
   DELETE
===================================== */

export async function deletePurchase(
  id
) {
  return request(
    () =>
      api.delete(
        `${BASE}/${normalizeId(
          id
        )}`
      ),
    "Failed deleting purchase"
  );
}

/* =====================================
   DEFAULT EXPORT
===================================== */

export default {
  getPurchases,
  getTodayPurchases,
  addPurchase,
  updatePurchase,
  deletePurchase
};
