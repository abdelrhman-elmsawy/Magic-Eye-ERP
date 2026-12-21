const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-transactional-workflows-"));
process.env.DB_FILE = path.join(directory, "transactional-workflows.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "transactional-workflows-admin";
process.env.ADMIN_PASS = "TransactionalWorkflowsPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const { recordStockMovement } = require("../utils/stockMovement");
const adminUser = db.get(
  "SELECT id, token_version FROM users WHERE username=?",
  [process.env.ADMIN_USER]
);
const token = jwt.sign(
  {
    id: adminUser.id,
    token_version: Number(adminUser.token_version || 0)
  },
  process.env.JWT_SECRET,
  { algorithm: "HS256", expiresIn: "1h" }
);

const app = express();
app.use(express.json());
app.use("/api/products", require("../routes/productRoutes"));
app.use("/api/sales", require("../routes/salesRoutes"));
app.use("/api/purchases", require("../routes/purchaseRoutes"));

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api";
});

function createProduct(name, options = {}) {
  const price = options.price === undefined ? 20 : options.price;
  const costPrice = options.costPrice === undefined ? 10 : options.costPrice;
  const quantity = options.quantity === undefined ? 5 : options.quantity;
  return db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES (?, ?, ?, ?, 0, 1)",
    [name, price, costPrice, quantity]
  ).lastInsertRowid;
}

function createPurchase(productId, productName, options = {}) {
  const quantity = options.quantity === undefined ? 2 : options.quantity;
  const unitPrice = options.unitPrice === undefined ? 10 : options.unitPrice;
  const total = options.total === undefined ? quantity * unitPrice : options.total;
  const previousPrice = options.previousPrice === undefined ? 20 : options.previousPrice;
  const previousCostPrice = options.previousCostPrice === undefined ? 10 : options.previousCostPrice;
  const appliedPrice = options.appliedPrice === undefined ? 20 : options.appliedPrice;
  const appliedCostPrice = options.appliedCostPrice === undefined ? 10 : options.appliedCostPrice;
  const createdProduct = options.createdProduct === undefined ? 0 : options.createdProduct;
  return db.run(
    "INSERT INTO purchases (product_id, product_name, quantity, unit_price, total, previous_price, previous_cost_price, applied_price, applied_cost_price, created_product, branch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)",
    [productId, productName, quantity, unitPrice, total, previousPrice, previousCostPrice, appliedPrice, appliedCostPrice, createdProduct]
  ).lastInsertRowid;
}

function createSale(productId, productName, quantity = 1) {
  return db.run(
    "INSERT INTO sales (product_id, product_name, customer_name, quantity, unit_price, total, profit, created_by, branch_id) VALUES (?, ?, 'Cash', ?, 20, ?, 10, ?, 1)",
    [productId, productName, quantity, 20 * quantity, adminUser.id]
  ).lastInsertRowid;
}

async function request(pathname, method, body, options = {}) {
  const response = await fetch(baseUrl + pathname, {
    method,
    headers: {
      authorization: "Bearer " + (options.token || token),
      ...(options.branchId ? { "x-branch-id": String(options.branchId) } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  return { response, body: await response.json() };
}

test("sale creation decrements stock and records financial values together", async () => {
  const productId = createProduct("Atomic Sale Widget", {
    price: 50,
    costPrice: 20,
    quantity: 5
  });
  const result = await request("/sales/sell", "POST", {
    id: productId,
    quantity: 2,
    customer_name: "Cash"
  });

  assert.equal(result.response.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.success, true);
  assert.equal(result.body.total, 100);
  assert.equal(result.body.profit, 60);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 3);

  const saved = db.get(
    "SELECT product_id, quantity, total, profit FROM sales WHERE id=?",
    [result.body.saleId]
  );
  assert.deepEqual(saved, {
    product_id: productId,
    quantity: 2,
    total: 100,
    profit: 60
  });
  assert.deepEqual(
    db.get("SELECT movement_type, quantity_delta, quantity_before, quantity_after, source_type, source_id FROM inventory_movements WHERE source_type='sale' AND source_id=?", [result.body.saleId]),
    {
      movement_type: "sale_issue",
      quantity_delta: -2,
      quantity_before: 5,
      quantity_after: 3,
      source_type: "sale",
      source_id: result.body.saleId
    }
  );
});

test("stock movement failure rolls back a sale and its stock decrement", async () => {
  const productId = createProduct("Rollback Sale Ledger Widget", { quantity: 4 });
  db.exec(`CREATE TRIGGER fail_test_sale_movement BEFORE INSERT ON inventory_movements
    WHEN NEW.movement_type='sale_issue' AND NEW.product_id=${Number(productId)}
    BEGIN SELECT RAISE(ABORT, 'forced sale movement failure'); END`);
  const beforeSales = db.get("SELECT COUNT(*) AS count FROM sales").count;
  const result = await request("/sales/sell", "POST", { id: productId, quantity: 1 });
  assert.equal(result.response.status, 500);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 4);
  assert.equal(db.get("SELECT COUNT(*) AS count FROM sales").count, beforeSales);
  db.exec("DROP TRIGGER fail_test_sale_movement");
});

test("sale insert failure rolls back the stock decrement", async () => {
  const productId = createProduct("Rollback Sale Widget", {
    price: 25,
    costPrice: 10,
    quantity: 4
  });
  db.exec([
    "CREATE TRIGGER fail_test_sale_insert",
    "BEFORE INSERT ON sales",
    "WHEN NEW.product_name='Rollback Sale Widget'",
    "BEGIN SELECT RAISE(ABORT, 'forced sale insert failure'); END;"
  ].join("\n"));

  const beforeSales = db.get("SELECT COUNT(*) AS count FROM sales").count;
  const result = await request("/sales/sell", "POST", {
    id: productId,
    quantity: 1,
    customer_name: "Cash"
  });

  assert.equal(result.response.status, 500, JSON.stringify(result.body));
  assert.equal(result.body.success, false);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 4);
  assert.equal(db.get("SELECT COUNT(*) AS count FROM sales").count, beforeSales);
  db.exec("DROP TRIGGER fail_test_sale_insert");
});

test("concurrent sales cannot oversell the last unit", async () => {
  const productId = createProduct("Concurrent Last Unit Widget", {
    price: 35,
    costPrice: 15,
    quantity: 1
  });
  const beforeSales = db.get("SELECT COUNT(*) AS count FROM sales WHERE product_id=?", [productId]).count;

  const results = await Promise.all([
    request("/sales/sell", "POST", { id: productId, quantity: 1 }),
    request("/sales/sell", "POST", { id: productId, quantity: 1 })
  ]);

  assert.deepEqual(results.map((result) => result.response.status).sort(), [200, 409]);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 0);
  assert.equal(db.get("SELECT COUNT(*) AS count FROM sales WHERE product_id=?", [productId]).count, beforeSales + 1);
});

test("sale deletion refuses a stock overflow and succeeds after stock is within bounds", async () => {
  const productId = createProduct("Sale Reversal Widget", {
    price: 20,
    costPrice: 10,
    quantity: 999998
  });
  const saleId = createSale(productId, "Sale Reversal Widget", 2);

  const blocked = await request("/sales/" + saleId, "DELETE");
  assert.equal(blocked.response.status, 409);
  assert.ok(db.get("SELECT id FROM sales WHERE id=?", [saleId]));
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 999998);

  db.run("UPDATE products SET quantity=999997 WHERE id=?", [productId]);
  const reversed = await request("/sales/" + saleId, "DELETE");
  assert.equal(reversed.response.status, 200, JSON.stringify(reversed.body));
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 999999);
  assert.equal(db.get("SELECT id FROM sales WHERE id=?", [saleId]), undefined);
  assert.deepEqual(
    db.get("SELECT movement_type, quantity_before, quantity_after FROM inventory_movements WHERE source_type='sale' AND source_id=? ORDER BY id DESC LIMIT 1", [saleId]),
    { movement_type: "sale_reversal", quantity_before: 999997, quantity_after: 999999 }
  );
});

test("purchase creation snapshots previous prices and reversal restores quantity and prices", async () => {
  const productId = createProduct("Purchase Snapshot Widget", {
    price: 20,
    costPrice: 10,
    quantity: 4
  });
  const created = await request("/purchases", "POST", {
    product_name: "Purchase Snapshot Widget",
    quantity: 3,
    cost_price: 25,
    price: 50
  });

  assert.equal(created.response.status, 200, JSON.stringify(created.body));
  assert.equal(created.body.total, 75);
  assert.deepEqual(
    db.get("SELECT previous_price, previous_cost_price, applied_price, applied_cost_price, created_product FROM purchases WHERE id=?", [created.body.purchaseId]),
    { previous_price: 20, previous_cost_price: 10, applied_price: 50, applied_cost_price: 25, created_product: 0 }
  );
  assert.deepEqual(
    db.get("SELECT quantity, price, cost_price FROM products WHERE id=?", [productId]),
    { quantity: 7, price: 50, cost_price: 25 }
  );

  const reversed = await request("/purchases/" + created.body.purchaseId, "DELETE");
  assert.equal(reversed.response.status, 200, JSON.stringify(reversed.body));
  assert.deepEqual(
    db.get("SELECT quantity, price, cost_price FROM products WHERE id=?", [productId]),
    { quantity: 4, price: 20, cost_price: 10 }
  );
  assert.equal(db.get("SELECT id FROM purchases WHERE id=?", [created.body.purchaseId]), undefined);
  assert.deepEqual(
    db.query("SELECT movement_type, quantity_delta, quantity_before, quantity_after FROM inventory_movements WHERE source_type='purchase' AND source_id=? ORDER BY id", [created.body.purchaseId]),
    [
      { movement_type: "purchase_receipt", quantity_delta: 3, quantity_before: 4, quantity_after: 7 },
      { movement_type: "purchase_reversal", quantity_delta: -3, quantity_before: 7, quantity_after: 4 }
    ]
  );
});

test("purchase movement failure rolls back the purchase and stock increase", async () => {
  const productId = createProduct("Rollback Purchase Ledger Widget", { quantity: 3 });
  db.exec(`CREATE TRIGGER fail_test_purchase_movement BEFORE INSERT ON inventory_movements
    WHEN NEW.movement_type='purchase_receipt' AND NEW.product_id=${Number(productId)}
    BEGIN SELECT RAISE(ABORT, 'forced purchase movement failure'); END`);
  const result = await request("/purchases", "POST", {
    product_name: "Rollback Purchase Ledger Widget", quantity: 2, cost_price: 10, price: 20
  });
  assert.equal(result.response.status, 500);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 3);
  assert.equal(db.get("SELECT COUNT(*) AS total FROM purchases WHERE product_id=?", [productId]).total, 0);
  db.exec("DROP TRIGGER fail_test_purchase_movement");
});

test("product opening stock, manual receipts, and retirement are recorded and readable after deletion", async () => {
  const created = await request("/products", "POST", {
    name: "Ledger Lifecycle Widget", price: 20, cost_price: 10, quantity: 5, min_quantity: 0
  });
  assert.equal(created.response.status, 200, JSON.stringify(created.body));
  const productId = created.body.productId;
  const stock = await request("/products/" + productId + "/stock", "PUT", { quantity: 2 });
  assert.equal(stock.response.status, 200, JSON.stringify(stock.body));
  assert.equal(stock.body.quantity, 7);

  const history = await request("/products/" + productId + "/stock-movements?limit=10", "GET");
  assert.equal(history.response.status, 200, JSON.stringify(history.body));
  assert.equal(history.body.legacyHistoryAvailable, false);
  assert.deepEqual(history.body.data.map((movement) => movement.movement_type), ["manual_receipt", "opening_balance"]);
  assert.equal(Object.hasOwn(history.body.data[0], "cost_price"), false);

  const removed = await request("/products/" + productId, "DELETE");
  assert.equal(removed.response.status, 200, JSON.stringify(removed.body));
  const preserved = db.get(
    "SELECT movement_type, quantity_delta, quantity_before, quantity_after FROM inventory_movements WHERE product_id=? ORDER BY id DESC LIMIT 1",
    [productId]
  );
  assert.deepEqual(preserved, {
    movement_type: "product_retirement",
    quantity_delta: -7,
    quantity_before: 7,
    quantity_after: 0
  });
  const afterDeletion = await request("/products/" + productId + "/stock-movements", "GET");
  assert.equal(afterDeletion.response.status, 200, JSON.stringify(afterDeletion.body));
  assert.equal(afterDeletion.body.pagination.total, 3);
});

test("stock movement history is restricted to the selected owner branch", async () => {
  const branchId = db.run(
    "INSERT INTO branches (code, name, is_active, is_default) VALUES ('LEDGER-SECOND', 'Ledger Second', 1, 0)"
  ).lastInsertRowid;
  const productId = db.run(
    "INSERT INTO products (name, price, cost_price, quantity, min_quantity, branch_id) VALUES ('Second Branch Ledger Widget', 20, 10, 2, 0, ?)",
    [branchId]
  ).lastInsertRowid;
  recordStockMovement(db, {
    productId,
    branchId,
    productName: "Second Branch Ledger Widget",
    movementType: "opening_balance",
    quantityDelta: 2,
    quantityBefore: 0,
    quantityAfter: 2,
    sourceType: "product",
    sourceId: productId
  });
  const ownerId = db.run(
    "INSERT INTO users (username, password, role, branch_id, is_active) VALUES ('ledger-owner-test', 'unused-test-hash', 'owner', 1, 1)"
  ).lastInsertRowid;
  const ownerToken = jwt.sign(
    { id: ownerId, token_version: 0 },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );

  const selectedBranch = await request(
    "/products/" + productId + "/stock-movements",
    "GET",
    undefined,
    { token: ownerToken, branchId }
  );
  assert.equal(selectedBranch.response.status, 200, JSON.stringify(selectedBranch.body));
  assert.equal(selectedBranch.body.data.length, 1);
  assert.equal(selectedBranch.body.data[0].product_id, productId);

  const otherBranch = await request(
    "/products/" + productId + "/stock-movements",
    "GET",
    undefined,
    { token: ownerToken, branchId: 1 }
  );
  assert.equal(otherBranch.response.status, 404);
});

test("concurrent purchases cannot exceed the stock quantity ceiling", async () => {
  const productId = createProduct("Concurrent Stock Ceiling Widget", {
    price: 20,
    costPrice: 10,
    quantity: 999998
  });
  const beforePurchases = db.get("SELECT COUNT(*) AS count FROM purchases WHERE product_id=?", [productId]).count;
  const payload = {
    product_name: "Concurrent Stock Ceiling Widget",
    quantity: 1,
    cost_price: 10,
    price: 20
  };

  const results = await Promise.all([
    request("/purchases", "POST", payload),
    request("/purchases", "POST", payload)
  ]);

  assert.deepEqual(results.map((result) => result.response.status).sort(), [200, 400]);
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 999999);
  assert.equal(db.get("SELECT COUNT(*) AS count FROM purchases WHERE product_id=?", [productId]).count, beforePurchases + 1);
});

test("purchase insert failure rolls back product creation and stock changes", async () => {
  db.exec([
    "CREATE TRIGGER fail_test_purchase_insert",
    "BEFORE INSERT ON purchases",
    "WHEN NEW.product_name='Rollback Purchase Widget'",
    "BEGIN SELECT RAISE(ABORT, 'forced purchase insert failure'); END;"
  ].join("\n"));

  const beforePurchases = db.get("SELECT COUNT(*) AS count FROM purchases").count;
  const result = await request("/purchases", "POST", {
    product_name: "Rollback Purchase Widget",
    quantity: 3,
    cost_price: 8,
    price: 15
  });

  assert.equal(result.response.status, 500, JSON.stringify(result.body));
  assert.equal(result.body.success, false);
  assert.equal(db.get("SELECT id FROM products WHERE name=?", ["Rollback Purchase Widget"]), undefined);
  assert.equal(db.get("SELECT COUNT(*) AS count FROM purchases").count, beforePurchases);
  db.exec("DROP TRIGGER fail_test_purchase_insert");
});

test("purchase reversal is blocked when dependent sales exist", async () => {
  const productId = createProduct("Purchase With Sales Widget", {
    price: 20,
    costPrice: 10,
    quantity: 6
  });
  const purchaseId = createPurchase(productId, "Purchase With Sales Widget", {
    quantity: 2,
    previousPrice: 18,
    previousCostPrice: 9
  });
  createSale(productId, "Purchase With Sales Widget", 1);

  const beforeQuantity = db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity;
  const result = await request("/purchases/" + purchaseId, "DELETE");

  assert.equal(result.response.status, 409);
  assert.equal(result.body.success, false);
  assert.ok(db.get("SELECT id FROM purchases WHERE id=?", [purchaseId]));
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, beforeQuantity);
});

test("purchase reversal must follow reverse purchase order and restores each price snapshot", async () => {
  const productId = createProduct("Purchase Order Widget", {
    price: 20,
    costPrice: 10,
    quantity: 10
  });
  const first = await request("/purchases", "POST", {
    product_name: "Purchase Order Widget",
    quantity: 2,
    cost_price: 15,
    price: 25
  });
  assert.equal(first.response.status, 200, JSON.stringify(first.body));

  const second = await request("/purchases", "POST", {
    product_name: "Purchase Order Widget",
    quantity: 3,
    cost_price: 18,
    price: 30
  });
  assert.equal(second.response.status, 200, JSON.stringify(second.body));

  const blocked = await request("/purchases/" + first.body.purchaseId, "DELETE");
  assert.equal(blocked.response.status, 409);
  assert.ok(db.get("SELECT id FROM purchases WHERE id=?", [first.body.purchaseId]));

  const reverseSecond = await request("/purchases/" + second.body.purchaseId, "DELETE");
  assert.equal(reverseSecond.response.status, 200, JSON.stringify(reverseSecond.body));
  assert.deepEqual(
    db.get("SELECT quantity, price, cost_price FROM products WHERE id=?", [productId]),
    { quantity: 12, price: 25, cost_price: 15 }
  );

  const reverseFirst = await request("/purchases/" + first.body.purchaseId, "DELETE");
  assert.equal(reverseFirst.response.status, 200, JSON.stringify(reverseFirst.body));
  assert.deepEqual(
    db.get("SELECT quantity, price, cost_price FROM products WHERE id=?", [productId]),
    { quantity: 10, price: 20, cost_price: 10 }
  );
});

test("legacy purchases without snapshots cannot be reversed by guessing", async () => {
  const productId = createProduct("Legacy Purchase Widget", {
    price: 35,
    costPrice: 22,
    quantity: 5
  });
  const legacyId = db.run(
    "INSERT INTO purchases (product_id, product_name, quantity, unit_price, total, branch_id) VALUES (?, ?, ?, ?, ?, 1)",
    [productId, "Legacy Purchase Widget", 2, 22, 44]
  ).lastInsertRowid;

  const result = await request("/purchases/" + legacyId, "DELETE");
  assert.equal(result.response.status, 409);
  assert.equal(result.body.success, false);
  assert.ok(db.get("SELECT id FROM purchases WHERE id=?", [legacyId]));
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 5);
});

test("purchase reversal refuses to clamp stock below zero", async () => {
  const productId = createProduct("Low Stock Purchase Widget", {
    price: 20,
    costPrice: 10,
    quantity: 1
  });
  const purchaseId = createPurchase(productId, "Low Stock Purchase Widget", {
    quantity: 3,
    previousPrice: 18,
    previousCostPrice: 9
  });

  const result = await request("/purchases/" + purchaseId, "DELETE");
  assert.equal(result.response.status, 409);
  assert.equal(result.body.success, false);
  assert.ok(db.get("SELECT id FROM purchases WHERE id=?", [purchaseId]));
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [productId]).quantity, 1);
});

test("purchase reversal refuses to overwrite a price changed after the purchase", async () => {
  const productId = createProduct("Manual Price Change Widget", { price: 20, costPrice: 10, quantity: 4 });
  const created = await request("/purchases", "POST", {
    product_name: "Manual Price Change Widget",
    quantity: 2,
    cost_price: 25,
    price: 50
  });
  assert.equal(created.response.status, 200, JSON.stringify(created.body));

  db.run("UPDATE products SET price=?, cost_price=? WHERE id=?", [55, 27, productId]);
  const result = await request("/purchases/" + created.body.purchaseId, "DELETE");
  assert.equal(result.response.status, 409);
  assert.equal(result.body.success, false);
  assert.ok(db.get("SELECT id FROM purchases WHERE id=?", [created.body.purchaseId]));
  assert.deepEqual(
    db.get("SELECT quantity, price, cost_price FROM products WHERE id=?", [productId]),
    { quantity: 6, price: 55, cost_price: 27 }
  );
});

test("reversing a pristine purchase-created product removes the new product", async () => {
  const created = await request("/purchases", "POST", {
    product_name: "Created By Purchase Widget",
    quantity: 3,
    cost_price: 12,
    price: 24
  });
  assert.equal(created.response.status, 200, JSON.stringify(created.body));
  const product = db.get("SELECT id FROM products WHERE name=?", ["Created By Purchase Widget"]);
  const snapshot = db.get("SELECT created_product, applied_price, applied_cost_price FROM purchases WHERE id=?", [created.body.purchaseId]);
  assert.deepEqual(snapshot, { created_product: 1, applied_price: 24, applied_cost_price: 12 });

  const reversed = await request("/purchases/" + created.body.purchaseId, "DELETE");
  assert.equal(reversed.response.status, 200, JSON.stringify(reversed.body));
  assert.equal(db.get("SELECT id FROM products WHERE id=?", [product.id]), undefined);
  assert.equal(db.get("SELECT id FROM purchases WHERE id=?", [created.body.purchaseId]), undefined);
  assert.deepEqual(
    db.query("SELECT movement_type, quantity_delta, quantity_before, quantity_after FROM inventory_movements WHERE source_type='purchase' AND source_id=? ORDER BY id", [created.body.purchaseId]),
    [
      { movement_type: "purchase_receipt", quantity_delta: 3, quantity_before: 0, quantity_after: 3 },
      { movement_type: "purchase_reversal", quantity_delta: -3, quantity_before: 3, quantity_after: 0 }
    ]
  );
});

test("reversing a purchase-created product is blocked if its stock was changed later", async () => {
  const created = await request("/purchases", "POST", {
    product_name: "Created Stock Changed Widget",
    quantity: 3,
    cost_price: 12,
    price: 24
  });
  assert.equal(created.response.status, 200, JSON.stringify(created.body));
  const product = db.get("SELECT id FROM products WHERE name=?", ["Created Stock Changed Widget"]);
  db.run("UPDATE products SET quantity=quantity+1 WHERE id=?", [product.id]);

  const result = await request("/purchases/" + created.body.purchaseId, "DELETE");
  assert.equal(result.response.status, 409);
  assert.equal(result.body.success, false);
  assert.ok(db.get("SELECT id FROM products WHERE id=?", [product.id]));
  assert.ok(db.get("SELECT id FROM purchases WHERE id=?", [created.body.purchaseId]));
  assert.equal(db.get("SELECT quantity FROM products WHERE id=?", [product.id]).quantity, 4);
});

test("purchase with a missing supplier is rejected without creating product or purchase rows", async () => {
  const productCount = db.get("SELECT COUNT(*) AS count FROM products").count;
  const purchaseCount = db.get("SELECT COUNT(*) AS count FROM purchases").count;

  const result = await request("/purchases", "POST", {
    supplier_id: 999999,
    product_name: "Missing Supplier Atomic Product",
    quantity: 2,
    cost_price: 10,
    price: 20
  });

  assert.equal(result.response.status, 404, JSON.stringify(result.body));
  assert.equal(result.body.success, false);
  assert.match(result.body.message, /supplier not found/i);
  assert.equal(db.get("SELECT COUNT(*) AS count FROM products").count, productCount);
  assert.equal(db.get("SELECT COUNT(*) AS count FROM purchases").count, purchaseCount);
  assert.equal(
    db.get("SELECT id FROM products WHERE name=?", ["Missing Supplier Atomic Product"]),
    undefined
  );
});

test.after(async () => {
  if (server?.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
