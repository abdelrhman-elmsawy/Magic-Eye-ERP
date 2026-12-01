const test = require("node:test");
const assert = require("node:assert/strict");

const helpersPromise = import("../../shared/bulkExport.mjs");

test("selected rows are matched by stable ID and retain source order", async () => {
  const { getSelectedRows } = await helpersPromise;
  const rows = [
    { id: 1, name: "First" },
    { id: "2", name: "Second" },
    { id: 3, name: "Third" }
  ];

  assert.deepEqual(getSelectedRows(rows, ["3", 1, "missing"]), [
    { id: 1, name: "First" },
    { id: 3, name: "Third" }
  ]);
  assert.deepEqual(getSelectedRows(rows, []), []);
  assert.deepEqual(getSelectedRows(null, [1]), []);
});

test("CSV content quotes cells, escapes quotes, and handles empty values", async () => {
  const { buildCsvContent } = await helpersPromise;
  const csv = buildCsvContent(
    [{ name: 'Acme "North"', phone: null, quantity: 12 }],
    [
      { key: "name", label: "Supplier" },
      { key: "phone", label: "Phone" },
      { key: "quantity", label: "Quantity" }
    ]
  );

  assert.equal(csv, '"Supplier","Phone","Quantity"\r\n"Acme ""North""","","12"');
});

test("CSV text cells neutralize spreadsheet formula prefixes without altering numeric values", async () => {
  const { buildCsvContent } = await helpersPromise;
  const csv = buildCsvContent(
    [
      { name: "=HYPERLINK(\"https://example.invalid\",\"open\")", quantity: -2 },
      { name: "Normal", quantity: 4 }
    ],
    [
      { key: "name", label: "Name" },
      { key: "quantity", label: "Quantity" }
    ]
  );

  assert.equal(
    csv,
    '"Name","Quantity"\r\n"\'=HYPERLINK(""https://example.invalid"",""open"")","-2"\r\n"Normal","4"'
  );
});
