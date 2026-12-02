import api from "../api";
import { clean } from "../utils/strings";
import { num } from "../utils/numbers";

/* =====================================
   CONFIG
===================================== */

const BASE =
  "/installments";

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
    ...(data.customer_id ? { customer_id: num(data.customer_id) } : {}),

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

function paymentPayload(amount) {
  if (amount === undefined || amount === null || amount === "") {
    return {};
  }

  const safeAmount = Number(amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new Error("Payment amount must be a finite number greater than zero");
  }

  return { amount: safeAmount };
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
   PAYMENT HISTORY
===================================== */

export async function getInstallmentPaymentHistory(id, params = {}) {
  try {
    const response = await api.get(
      `${BASE}/${normalizeId(id)}/payments`,
      { params }
    );
    return response?.data ?? null;
  } catch (error) {
    throwError(error, "Failed loading payment history");
  }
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
  addInstallment,
  payInstallment,
  getInstallmentPaymentHistory,
  deleteInstallment
};
