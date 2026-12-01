const test = require("node:test");
const assert = require("node:assert/strict");
const helpersPromise = import("../../shared/alertNavigation.mjs");

test("stock alerts open Products with a trimmed product search query", async () => {
  const { resolveAlertDestination } = await helpersPromise;
  assert.deepEqual(
    resolveAlertDestination({ type: "stock", text: "  USB Adapter  " }),
    { route: "products", searchQuery: "USB Adapter" }
  );
});

test("finance alerts open Installments with a customer search query", async () => {
  const { resolveAlertDestination } = await helpersPromise;
  assert.deepEqual(
    resolveAlertDestination({
      type: "finance",
      searchQuery: "  Customer One ",
      text: "ignored fallback"
    }),
    { route: "installments", searchQuery: "Customer One" }
  );
});

test("unknown alert types and empty search targets have no destination", async () => {
  const { resolveAlertDestination } = await helpersPromise;
  assert.equal(resolveAlertDestination({ type: "security", text: "User One" }), null);
  assert.equal(resolveAlertDestination({ type: "stock", text: "   " }), null);
  assert.equal(resolveAlertDestination(null), null);
});

test("alert dismissal storage is isolated by user and branch", async () => {
  const { alertDismissalStorageKey } = await helpersPromise;
  const first = alertDismissalStorageKey(7, 1);
  assert.equal(first, alertDismissalStorageKey(7, 1));
  assert.notEqual(first, alertDismissalStorageKey(7, 2));
  assert.notEqual(first, alertDismissalStorageKey(8, 1));
});

test("alert dismissal storage safely handles missing identity and branch", async () => {
  const { alertDismissalStorageKey } = await helpersPromise;
  assert.equal(
    alertDismissalStorageKey(null, null),
    "magic-eye-closed-alerts:v1:anonymous:unassigned"
  );
  assert.equal(
    alertDismissalStorageKey("user:two", "3"),
    "magic-eye-closed-alerts:v1:user%3Atwo:3"
  );
  assert.equal(
    alertDismissalStorageKey(7, 0),
    "magic-eye-closed-alerts:v1:7:unassigned"
  );
});
