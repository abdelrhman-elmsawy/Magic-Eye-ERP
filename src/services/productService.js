import api from "../api";
import { clean } from "../utils/strings";
import { num } from "../utils/numbers";

/* =====================================
   CONFIG
===================================== */

const PRODUCT_BASE =
  "/products";

const SALES_BASE =
  "/sales";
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
    "Request failed"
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
   PRODUCT PAYLOAD
===================================== */

function productPayload(
  data = {}
) {
  const payload = {
    name: clean(
      data.name
    ),

    price: num(
      data.price
    ),

    cost_price:
      num(
        data.cost_price
      ),

    quantity:
      num(
        data.quantity
      ),

    min_quantity:
      num(
        data.min_quantity
      ),

    category:
      clean(
        data.category
      ),

    barcode:
      clean(
        data.barcode
      )
  };

  if (
    !payload.name
  ) {
    throw new Error(
      "Product name is required"
    );
  }

  if (
    payload.price < 0
  ) {
    throw new Error(
      "Invalid product price"
    );
  }

  if (
    payload.cost_price <
    0
  ) {
    throw new Error(
      "Invalid cost price"
    );
  }

  if (
    payload.quantity <
    0
  ) {
    throw new Error(
      "Invalid quantity"
    );
  }

  if (
    payload.min_quantity <
    0
  ) {
    throw new Error(
      "Invalid minimum quantity"
    );
  }

  return payload;
}

/* =====================================
   SALES PAYLOAD
===================================== */

function salePayload({
  id,
  quantity,
  customer_name,
  customer_id
}) {
  const safeQty =
    num(quantity);

  if (
    safeQty <= 0
  ) {
    throw new Error(
      "Quantity must be greater than zero"
    );
  }

  return {
    id: num(id),

    quantity:
      safeQty,

    customer_name:
      clean(
        customer_name
      ),

    ...(customer_id ? { customer_id: num(customer_id) } : {})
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
   PRODUCTS
===================================== */

export async function getProducts(
  params = {}
) {
  return request(
    () =>
      api.get(
        PRODUCT_BASE,
        {
          params
        }
      ),
    "Failed loading products"
  );
}

export async function getProduct(
  id
) {
  return request(
    () =>
      api.get(
        `${PRODUCT_BASE}/${normalizeId(
          id
        )}`
      ),
    "Failed loading product"
  );
}

export async function getProductByBarcode(
  barcode
) {
  const code = clean(barcode);

  if (!code) {
    return null;
  }

  return request(
    () =>
      api.get(
        `${PRODUCT_BASE}/lookup/barcode`,
        {
          params: { code }
        }
      ),
    "Failed looking up product barcode"
  );
}

export async function addProduct(
  data
) {
  return request(
    () =>
      api.post(
        PRODUCT_BASE,
        productPayload(
          data
        )
      ),
    "Failed creating product"
  );
}

export async function updateProduct(
  id,
  data
) {
  return request(
    () =>
      api.put(
        `${PRODUCT_BASE}/${normalizeId(
          id
        )}`,
        productPayload(
          data
        )
      ),
    "Failed updating product"
  );
}

export async function deleteProduct(
  id
) {
  return request(
    () =>
      api.delete(
        `${PRODUCT_BASE}/${normalizeId(
          id
        )}`
      ),
    "Failed deleting product"
  );
}

export async function updateStock(
  id,
  quantity
) {
  const safeQty =
    num(quantity);

  if (
    safeQty < 0
  ) {
    throw new Error(
      "Invalid stock quantity"
    );
  }

  return request(
    () =>
      api.put(
        `${PRODUCT_BASE}/${normalizeId(
          id
        )}/stock`,
        {
          quantity:
            safeQty
        }
      ),
    "Failed updating stock"
  );
}

export async function getStockMovements(id, page = 1) {
  try {
    const response = await api.get(
      `${PRODUCT_BASE}/${normalizeId(id)}/stock-movements`,
      { params: { page, limit: 25 } }
    );
    return response?.data || { data: [], pagination: { page, limit: 25, total: 0 } };
  } catch (error) {
    throwError(error, "Failed loading stock history");
  }
}

/* =====================================
   SALES
===================================== */

export async function sellProduct(
  id,
  quantity,
  customer_name = "",
  customer_id = null
) {
  return request(
    () =>
      api.post(
        `${SALES_BASE}/sell`,
        salePayload({
          id,
          quantity,
          customer_name,
          customer_id
        })
      ),
    "Sale failed"
  );
}

export async function getSales(
  params = {}
) {
  return request(
    () =>
      api.get(
        SALES_BASE,
        {
          params
        }
      ),
    "Failed loading sales"
  );
}

export async function deleteSale(
  id
) {
  return request(
    () =>
      api.delete(
        `${SALES_BASE}/${normalizeId(
          id
        )}`
      ),
    "Failed deleting sale"
  );
}

/* =====================================
   DEFAULT EXPORT
===================================== */

export default {
  getProducts,
  getProduct,
  addProduct,
  updateProduct,
  deleteProduct,
  updateStock,
  getStockMovements,
  sellProduct,
  getSales,
  deleteSale
};
