const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-role-access-"));
process.env.DB_FILE = path.join(directory, "role-access.db");
process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters-long";
process.env.ADMIN_USER = "role-access-admin";
process.env.ADMIN_PASS = "RoleAccessPassword123";
process.env.NODE_ENV = "test";

const db = require("../db");
const adminUser = db.get("SELECT id, token_version FROM users WHERE username=?", [process.env.ADMIN_USER]);

function createUser(role) {
  return db.run(
    "INSERT INTO users (username,password,role,branch_id,is_active) VALUES (?,?,?,?,1)",
    ["role-access-" + role, "not-used-by-this-test", role, 1]
  ).lastInsertRowid;
}

const userIds = Object.fromEntries(
  ["owner","superadmin","manager","cashier","storekeeper","accountant","staff"]
    .map((role) => [role, createUser(role)])
);

function tokenFor(userId) {
  const user = db.get("SELECT id, token_version FROM users WHERE id=?", [userId]);
  return jwt.sign(
    { id: user.id, token_version: Number(user.token_version || 0) },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
}

const tokens = {
  admin: tokenFor(adminUser.id),
  ...Object.fromEntries(Object.entries(userIds).map(([role, id]) => [role, tokenFor(id)]))
};

const productId = db.run(
  "INSERT INTO products (name,barcode,category,price,cost_price,quantity,min_quantity,branch_id) VALUES (?,?,?,?,?,?,?,1)",
  ["Role Access Widget","ROLE-ACCESS-001","Test",50,30,10,1]
).lastInsertRowid;
const customerId = db.run(
  "INSERT INTO customers (name,phone,address,branch_id) VALUES (?,?,?,1)",
  ["Role Access Customer","01010000000","Role Access Address"]
).lastInsertRowid;
const supplierId = db.run(
  "INSERT INTO suppliers (name,phone,company,address,branch_id) VALUES (?,?,?,?,1)",
  ["Role Access Supplier","01020000000","Role Access Trading","Role Access Address"]
).lastInsertRowid;

db.run(
  "INSERT INTO purchases (supplier_id,supplier_name,product_id,product_name,quantity,unit_price,total,previous_price,previous_cost_price,applied_price,applied_cost_price,created_product,branch_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1)",
  [supplierId,"Role Access Supplier",productId,"Role Access Widget",2,30,60,45,25,50,30,0]
);
db.run(
  "INSERT INTO sales (product_id,customer_id,product_name,customer_name,quantity,unit_price,total,profit,created_by,branch_id) VALUES (?,?,?,?,?,?,?,?,?,1)",
  [productId,customerId,"Role Access Widget","Role Access Customer",1,50,50,20,adminUser.id]
);
db.run(
  "INSERT INTO installments (customer_id,customer_name,phone,product_name,total,paid,remaining,months,branch_id) VALUES (?,?,?,?,?,?,?,?,1)",
  [customerId,"Role Access Customer","01010000000","Role Access Widget",100,20,80,4]
);

const app = express();
app.use(express.json());
app.use("/api/products", require("../routes/productRoutes"));
app.use("/api/sales", require("../routes/salesRoutes"));
app.use("/api/purchases", require("../routes/purchaseRoutes"));
app.use("/api/customers", require("../routes/customerRoutes"));
app.use("/api/suppliers", require("../routes/supplierRoutes"));
app.use("/api/installments", require("../routes/installmentRoutes"));
app.use("/api/search", require("../routes/searchRoutes"));
app.use("/api/dashboard", require("../routes/dashboardRoutes"));

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
  baseUrl = "http://127.0.0.1:" + server.address().port + "/api";
});

async function request(pathname, role, method = "GET", body) {
  const response = await fetch(baseUrl + pathname, {
    method,
    headers: {
      authorization: "Bearer " + tokens[role],
      ...(body ? { "content-type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  return { response, body: await response.json() };
}

const access = {
  products: ["admin","owner","superadmin","manager","cashier","storekeeper","accountant","staff"],
  sales: ["admin","owner","superadmin","manager","cashier","accountant","staff"],
  purchases: ["admin","owner","superadmin","manager","storekeeper","accountant"],
  customers: ["admin","owner","superadmin","manager","cashier","accountant","staff"],
  suppliers: ["admin","owner","superadmin","manager","storekeeper"],
  installments: ["admin","owner","superadmin","manager","accountant","staff"]
};

const paths = {
  products: "/products",
  sales: "/sales",
  purchases: "/purchases",
  customers: "/customers",
  suppliers: "/suppliers",
  installments: "/installments"
};

for (const [resource, allowedRoles] of Object.entries(access)) {
  for (const role of Object.keys(tokens)) {
    test(role + " " + resource + " API access follows the shared resource policy", async () => {
      const result = await request(paths[resource], role);
      const shouldAllow = allowedRoles.includes(role);
      assert.equal(result.response.status, shouldAllow ? 200 : 403, role + " " + resource + ": " + JSON.stringify(result.body));
      assert.equal(result.body.success, shouldAllow);
    });
  }
}

test("cashier can use the POS sell endpoint but accountant cannot use it outside the Reports data scope", async () => {
  const denied = await request("/sales/sell", "accountant", "POST", {
    id: productId,
    quantity: 1,
    customer_name: "Cash"
  });
  assert.equal(denied.response.status, 403);

  const storekeeperDenied = await request("/sales/sell", "storekeeper", "POST", {
    id: productId,
    quantity: 1,
    customer_name: "Cash"
  });
  assert.equal(storekeeperDenied.response.status, 403);

  const allowed = await request("/sales/sell", "cashier", "POST", {
    id: productId,
    quantity: 1,
    customer_name: "Cash"
  });
  assert.equal(allowed.response.status, 200, JSON.stringify(allowed.body));
  assert.equal(allowed.body.success, true);
});

test("manager can read purchase report data but cannot create through the hidden Purchases page", async () => {
  const visible = await request("/purchases", "manager");
  assert.equal(visible.response.status, 200);
  const create = await request("/purchases", "manager", "POST", {
    product_name: "Manager Hidden Purchase",
    quantity: 1,
    cost_price: 10,
    price: 20
  });
  assert.equal(create.response.status, 403);
  assert.equal(db.get("SELECT id FROM products WHERE name=?", ["Manager Hidden Purchase"]), undefined);
});

test("manager can read installment report data but cannot pay through the hidden Installments page", async () => {
  const visible = await request("/installments", "manager");
  assert.equal(visible.response.status, 200);
  const pay = await request("/installments/1/pay", "manager", "PUT", { amount: 1 });
  assert.equal(pay.response.status, 403);
});

test("non-financial product roles never receive cost price through the product API", async () => {
  for (const role of ["cashier","storekeeper","accountant","staff"]) {
    const result = await request("/products", role);
    assert.equal(result.response.status, 200);
    assert.equal(Object.hasOwn(result.body.data[0], "cost_price"), false, role);
  }
  for (const role of ["admin","owner","superadmin","manager"]) {
    const result = await request("/products", role);
    assert.equal(result.response.status, 200);
    assert.equal(result.body.data[0].cost_price, 30, role);
  }
});

test("accountant can load report source data without gaining purchase cost or profit fields", async () => {
  const purchases = await request("/purchases", "accountant");
  assert.equal(purchases.response.status, 200);
  const fixturePurchases = purchases.body.data.filter(
    (row) => Number(row.product_id) === Number(productId)
  );
  assert.equal(fixturePurchases.length, 1);
  assert.equal(Object.hasOwn(fixturePurchases[0], "total"), false);
  assert.equal(Object.hasOwn(fixturePurchases[0], "unit_price"), false);

  const sales = await request("/sales", "accountant");
  assert.equal(sales.response.status, 200);
  const fixtureSales = sales.body.data.filter(
    (row) => Number(row.customer_id) === Number(customerId)
  );
  assert.equal(fixtureSales.length, 1);
  assert.equal(Object.hasOwn(fixtureSales[0], "profit"), false);
  assert.ok(
    sales.body.data.every((row) => !Object.hasOwn(row, "profit")),
    "accountant must not receive profit on any report-source sale row"
  );
});

test("staff and cashier are blocked from purchase and supplier APIs they do not have", async () => {
  for (const role of ["staff","cashier"]) {
    assert.equal((await request("/purchases", role)).response.status, 403);
    assert.equal((await request("/suppliers", role)).response.status, 403);
  }
});

test("customer profile redacts sales profit and hides installment records from cashier", async () => {
  const result = await request("/customers/" + customerId, "cashier");
  assert.equal(result.response.status, 200);
  assert.equal(result.body.data.sales.length, 1);
  assert.equal(Object.hasOwn(result.body.data.sales[0], "profit"), false);
  assert.deepEqual(result.body.data.installments, []);
});

test("global search only returns resources authorized for the current role", async () => {
  const cashier = await request("/search/all/Role", "cashier");
  assert.equal(cashier.response.status, 200);
  assert.ok(cashier.body.data.products.length > 0);
  assert.ok(cashier.body.data.customers.length > 0);
  assert.ok(cashier.body.data.sales.length > 0);
  assert.deepEqual(cashier.body.data.suppliers, []);
  assert.deepEqual(cashier.body.data.purchases, []);
  assert.deepEqual(cashier.body.data.installments, []);

  const storekeeper = await request("/search/all/Role", "storekeeper");
  assert.equal(storekeeper.response.status, 200);
  assert.ok(storekeeper.body.data.products.length > 0);
  assert.ok(storekeeper.body.data.suppliers.length > 0);
  assert.ok(storekeeper.body.data.purchases.length > 0);
  assert.ok(storekeeper.body.data.purchases.every((row) =>
    !Object.hasOwn(row, "total") && !Object.hasOwn(row, "unit_price") && !Object.hasOwn(row, "cost_price")
  ));
  assert.deepEqual(storekeeper.body.data.customers, []);
  assert.deepEqual(storekeeper.body.data.sales, []);
  assert.deepEqual(storekeeper.body.data.installments, []);
});

test("dedicated product, customer, and supplier search endpoints use branch and keyword bindings", async () => {
  const products = await request("/search/products/Role%20Access", "cashier");
  assert.equal(products.response.status, 200, JSON.stringify(products.body));
  assert.ok(products.body.data.some((row) => Number(row.id) === Number(productId)));

  const customers = await request("/search/customers/Role%20Access", "cashier");
  assert.equal(customers.response.status, 200, JSON.stringify(customers.body));
  assert.ok(customers.body.data.some((row) => Number(row.id) === Number(customerId)));

  const suppliers = await request("/search/suppliers/Role%20Access", "storekeeper");
  assert.equal(suppliers.response.status, 200, JSON.stringify(suppliers.body));
  assert.ok(suppliers.body.data.some((row) => Number(row.id) === Number(supplierId)));
});

test("dashboard data is available to all roles but financial aggregates remain role-filtered", async () => {
  for (const role of Object.keys(tokens)) {
    const result = await request("/dashboard/stats", role);
    assert.equal(result.response.status, 200, role);
    assert.equal(result.body.success, true);
    if (["admin","owner","superadmin","manager"].includes(role)) {
      assert.equal(Object.hasOwn(result.body, "profit"), true);
    } else {
      assert.equal(Object.hasOwn(result.body, "profit"), false);
      assert.equal(Object.hasOwn(result.body, "purchases"), false);
    }
  }
});

test.after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db.raw?.open) db.raw.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
