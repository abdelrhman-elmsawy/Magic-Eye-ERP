const test = require("node:test");
const assert = require("node:assert/strict");

const helpersPromise = import("../../shared/savedSearches.mjs");

test("saved search keys are isolated by module, user, and branch", async () => {
  const { getSavedSearchStorageKey } = await helpersPromise;
  const first = getSavedSearchStorageKey({ module: "products", userId: 7, branchId: 1 });

  assert.equal(first, "magic-eye:saved-searches:v1:products:7:1");
  assert.notEqual(first, getSavedSearchStorageKey({ module: "products", userId: 7, branchId: 2 }));
  assert.notEqual(first, getSavedSearchStorageKey({ module: "products", userId: 8, branchId: 1 }));
  assert.notEqual(first, getSavedSearchStorageKey({ module: "customers", userId: 7, branchId: 1 }));
});

test("saved search keys reject unsupported modules and invalid identity or branch values", async () => {
  const { getSavedSearchStorageKey } = await helpersPromise;

  assert.equal(getSavedSearchStorageKey({ module: "sales", userId: 7, branchId: 1 }), null);
  assert.equal(getSavedSearchStorageKey({ module: "products", userId: "", branchId: 1 }), null);
  assert.equal(getSavedSearchStorageKey({ module: "products", userId: 7, branchId: 0 }), null);
  assert.equal(getSavedSearchStorageKey({ module: "products", userId: 7, branchId: "2.5" }), null);
});

test("malformed storage and invalid saved-search entries are ignored safely", async () => {
  const { parseSavedSearches } = await helpersPromise;

  assert.deepEqual(parseSavedSearches("{broken"), []);
  assert.deepEqual(parseSavedSearches("null"), []);
  assert.deepEqual(
    parseSavedSearches(JSON.stringify([
      null,
      { id: "one", name: "  Low stock  ", query: "  cable " },
      { id: "one", name: "Duplicate id", query: "ignored" },
      { id: "two", name: "", query: "missing name" },
      { id: "three", name: "Missing query", query: " " }
    ])),
    [{ id: "one", name: "Low stock", query: "cable" }]
  );
});

test("saved searches are trimmed, bounded, and capped at eight entries", async () => {
  const { normalizeSavedSearches, MAX_SAVED_SEARCHES } = await helpersPromise;
  const result = normalizeSavedSearches(
    Array.from({ length: 12 }, (_, index) => ({
      id: String(index),
      name: ` Saved ${index} `,
      query: ` query ${index} `
    }))
  );

  assert.equal(result.length, MAX_SAVED_SEARCHES);
  assert.equal(result[0].name, "Saved 0");
  assert.equal(result[0].query, "query 0");
  assert.ok(result.every((item) => item.name.length <= 40 && item.query.length <= 200));
});

test("saving a name already in use updates that saved search instead of duplicating it", async () => {
  const { saveSavedSearch } = await helpersPromise;
  const current = [{ id: "one", name: "Low stock", query: "adapter" }];
  const next = saveSavedSearch(current, {
    id: "two",
    name: " low STOCK ",
    query: "charger"
  });

  assert.deepEqual(next, [{ id: "one", name: "low STOCK", query: "charger" }]);
});

test("the saved-search limit does not silently evict an existing item", async () => {
  const { saveSavedSearch, MAX_SAVED_SEARCHES } = await helpersPromise;
  const current = Array.from({ length: MAX_SAVED_SEARCHES }, (_, index) => ({
    id: String(index),
    name: `Saved ${index}`,
    query: `query ${index}`
  }));

  assert.deepEqual(
    saveSavedSearch(current, { id: "new", name: "New view", query: "anything" }),
    current
  );
});

test("removing a saved search leaves other entries intact", async () => {
  const { removeSavedSearch } = await helpersPromise;
  const current = [
    { id: "one", name: "First", query: "a" },
    { id: "two", name: "Second", query: "b" }
  ];

  assert.deepEqual(removeSavedSearch(current, "one"), [
    { id: "two", name: "Second", query: "b" }
  ]);
});
