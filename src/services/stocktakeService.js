import api from "../api";

function extract(response) {
  return response?.data?.data ?? response?.data ?? null;
}

function throwError(error, fallback) {
  throw new Error(error?.response?.data?.message || error?.message || fallback);
}

async function request(fn, fallback) {
  try {
    return extract(await fn());
  } catch (error) {
    throwError(error, fallback);
  }
}

export function getStocktakes() {
  return request(() => api.get("/stocktakes", { params: { limit: 100 } }), "Failed to load stocktakes");
}

export function createStocktake(note = "") {
  return request(() => api.post("/stocktakes", { note }), "Failed to start stocktake");
}

export function getStocktake(id) {
  return request(() => api.get(`/stocktakes/${encodeURIComponent(String(id))}`), "Failed to load stocktake");
}

export function recordStocktakeCount(id, productId, countedQuantity, note = "") {
  return request(
    () => api.post(`/stocktakes/${encodeURIComponent(String(id))}/counts`, {
      productId,
      countedQuantity,
      note
    }),
    "Failed to save stock count"
  );
}

export function scanStocktakeBarcode(id, { barcode, quantity = 1, mode = "increment", note = "", expectedLastCountId } = {}) {
  const payload = { barcode, quantity, mode, note };
  if (expectedLastCountId !== undefined && expectedLastCountId !== null) {
    payload.expectedLastCountId = expectedLastCountId;
  }
  return request(
    () => api.post(`/stocktakes/${encodeURIComponent(String(id))}/scan`, payload),
    "Failed to record scanned count"
  );
}

export function approveStocktake(id, { reason = "", lineReasons = {} } = {}) {
  return request(
    () => api.post(`/stocktakes/${encodeURIComponent(String(id))}/approve`, { reason, lineReasons }),
    "Failed to approve stocktake"
  );
}
