export const MAX_SAVED_SEARCHES = 8;
export const MAX_SAVED_SEARCH_NAME = 40;
export const MAX_SAVED_SEARCH_QUERY = 200;

const SUPPORTED_MODULES = new Set(["products", "customers", "suppliers"]);

export function getSavedSearchStorageKey({ module, userId, branchId } = {}) {
  const moduleKey = String(module ?? "").trim().toLowerCase();
  const userKey = String(userId ?? "").trim();
  const branch = Number(branchId);

  if (
    !SUPPORTED_MODULES.has(moduleKey) ||
    !userKey ||
    !Number.isSafeInteger(branch) ||
    branch <= 0
  ) {
    return null;
  }

  return `magic-eye:saved-searches:v1:${moduleKey}:${encodeURIComponent(userKey)}:${branch}`;
}

export function normalizeSavedSearches(value) {
  if (!Array.isArray(value)) return [];

  const seenIds = new Set();
  const normalized = [];

  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;

    const id = String(item.id ?? "").trim().slice(0, 80);
    const name = String(item.name ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_SAVED_SEARCH_NAME);
    const query = String(item.query ?? "").trim().slice(0, MAX_SAVED_SEARCH_QUERY);

    if (!id || !name || !query || seenIds.has(id)) continue;

    seenIds.add(id);
    normalized.push({ id, name, query });
    if (normalized.length >= MAX_SAVED_SEARCHES) break;
  }

  return normalized;
}

export function parseSavedSearches(serialized) {
  if (typeof serialized !== "string" || !serialized.trim()) return [];

  try {
    return normalizeSavedSearches(JSON.parse(serialized));
  } catch {
    return [];
  }
}

export function saveSavedSearch(items, candidate) {
  const current = normalizeSavedSearches(items);
  if (!candidate || typeof candidate !== "object") return current;

  const id = String(candidate.id ?? "").trim().slice(0, 80);
  const name = String(candidate.name ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_SAVED_SEARCH_NAME);
  const query = String(candidate.query ?? "").trim().slice(0, MAX_SAVED_SEARCH_QUERY);

  if (!id || !name || !query) return current;

  const duplicate = current.find((item) => item.name.toLowerCase() === name.toLowerCase());
  if (!duplicate && current.length >= MAX_SAVED_SEARCHES) return current;

  const next = {
    id: duplicate?.id || id,
    name,
    query
  };

  return [next, ...current.filter((item) => item.id !== next.id)].slice(0, MAX_SAVED_SEARCHES);
}

export function removeSavedSearch(items, id) {
  const targetId = String(id ?? "");
  return normalizeSavedSearches(items).filter((item) => item.id !== targetId);
}
