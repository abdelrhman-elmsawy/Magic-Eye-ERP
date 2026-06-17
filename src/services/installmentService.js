import api from "../api";

/* =====================================
   CONFIG
===================================== */

const BASE =
  "/installments";

import { clean } from "../utils/strings"; // Centralized clean utility
import { num } from "../utils/numbers"; // Centralized num utility

/* =====================================
   CONFIG
===================================== */

const BASE =
  "/customers";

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
    "Installment request failed"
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
  const total =
    num(
      data.total
    );

  const paid =
    num(
      data.paid
    );

  const months =
    Math.max(
      1,
      num(
        data.months
      ) || 1
    );

  const customer =
    clean(
      data.customer_name
    );

  const product =
    clean(
      data.product_name
    );

  if (
    !customer
  ) {
    throw new Error(
      "Customer name is required"
    );
  }

  if (
    !product
  ) {
    throw new Error(
      "Product name is required"
    );
  }

  if (
    total <= 0
  ) {
    throw new Error(
      "Total amount must be greater than zero"
    );
  }

  if (
    paid < 0
  ) {
    throw new Error(
      "Invalid paid amount"
    );
  }

  if (
    paid > total
  ) {
    throw new Error(
      "Paid amount cannot exceed total"
    );
  }

  return {
    customer_name:
      customer,

    phone:
      clean(
        data.phone
      ),

    product_name:
      product,

    total,

    paid,

    remaining:
      Math.max(
        0,
        total - paid
      ),

    months,

    monthly_amount:
      Number(
        (
          total /
          months
        ).toFixed(2)
      ),

    note:
      clean(
        data.note
      )
  };
}

/* =====================================
   PAYMENT PAYLOAD
===================================== */

function paymentPayload(
  amount
) {
  const safeAmount =
    num(amount);

  if (
    safeAmount <= 0
  ) {
    throw new Error(
      "Payment amount must be greater than zero"
    );
  }

  return {
    amount:
      safeAmount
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

export async function getInstallments(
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
    "Failed loading installments"
  );
}

/* =====================================
   GET ACTIVE
===================================== */

export async function getActiveInstallments() {
  return request(
    () =>
      api.get(
        `${BASE}/active`
      ),
    "Failed loading active installments"
  );
}

/* =====================================
   GET OVERDUE
===================================== */

export async function getOverdueInstallments() {
  return request(
    () =>
      api.get(
        `${BASE}/overdue`
      ),
    "Failed loading overdue installments"
  );
}

/* =====================================
   GET ONE
===================================== */

export async function getInstallment(
  id
) {
  return request(
    () =>
      api.get(
        `${BASE}/${normalizeId(
          id
        )}`
      ),
    "Failed loading installment"
  );
}

/* =====================================
   ADD
===================================== */

export async function addInstallment(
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
    "Failed creating installment"
  );
}

/* =====================================
   UPDATE
===================================== */

export async function updateInstallment(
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
    "Failed updating installment"
  );
}

/* =====================================
   PAY
===================================== */

export async function payInstallment(
  id,
  amount
) {
  return request(
    () =>
      api.put(
        `${BASE}/${normalizeId(
          id
        )}/pay`,
        paymentPayload(
          amount
        )
      ),
    "Payment failed"
  );
}

/* =====================================
   DELETE
===================================== */

export async function deleteInstallment(
  id
) {
  return request(
    () =>
      api.delete(
        `${BASE}/${normalizeId(
          id
        )}`
      ),
    "Failed deleting installment"
  );
}

/* =====================================
   DEFAULT EXPORT
===================================== */

export default {
  getInstallments,
  getActiveInstallments,
  getOverdueInstallments,
  getInstallment,
  addInstallment,
  updateInstallment,
  payInstallment,
  deleteInstallment
};
