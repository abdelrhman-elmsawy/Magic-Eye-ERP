export function resolveAlertDestination(alert) {
  const type = String(alert?.type || "");
  const searchQuery = String(alert?.searchQuery || alert?.text || "").trim();

  if (!searchQuery) return null;

  if (type === "stock") {
    return { route: "products", searchQuery };
  }

  if (type === "finance") {
    return { route: "installments", searchQuery };
  }

  return null;
}

export function alertDismissalStorageKey(userId, branchId) {
  const userKey = encodeURIComponent(String(userId ?? "anonymous"));
  const numericBranchId = Number(branchId);
  const branchKey = Number.isSafeInteger(numericBranchId) && numericBranchId > 0
    ? String(numericBranchId)
    : "unassigned";

  return `magic-eye-closed-alerts:v1:${userKey}:${branchKey}`;
}
