const router =
  require("express").Router();
const { apiRateLimit } = require("../middleware/rateLimit");
router.use(apiRateLimit);

const db =
  require("../db");

const { emitToBranch } = require("../utils/branchSocket");

const auth =
  require("../middleware/auth");

const admin =
  require("../middleware/admin");

const logActivity =
  require("../utils/logger");
const { roundMoney } = require("../utils/money");
const { getPagination } = require("../utils/pagination");
const { canViewFinancialDetails } = require("../utils/rolePolicy");
const { requireResource, requirePage } = require("../middleware/authorizeResource");
const branchContext = require("../middleware/branchContext");
const { recordStockMovement } = require("../utils/stockMovement");

/* =======================================
   HELPERS
======================================= */

function clean(v) {
  return String(v || "").trim();
}

function num(v) {
  const n =
    Number(v);

  return isNaN(n)
    ? 0
    : n;
}

function emit(req) {
  const io = req.app.get("io");
  emitToBranch(io, req.branchId, "salesUpdated");
  emitToBranch(io, req.branchId, "productsUpdated");
  emitToBranch(io, req.branchId, "dashboardUpdated");
}

function getProduct(
  id,
  branchId
){

return db.get(
`
SELECT *
FROM products
WHERE id=? AND branch_id=?
LIMIT 1
`,
[id, branchId]
);

}

function resolveCustomerIdentity(rawId, customerName, branchId) {
  const suppliedId = rawId !== undefined && rawId !== null && rawId !== "";
  if (suppliedId) {
    const id = Number(rawId);
    if (!Number.isSafeInteger(id) || id <= 0) { const error = new Error("Invalid customer id"); error.status = 400; throw error; }
    const customer = db.get("SELECT id, name FROM customers WHERE id=? AND branch_id=? LIMIT 1", [id, branchId]);
    if (!customer) { const error = new Error("Customer not found"); error.status = 404; throw error; }
    if (customerName && customerName.toLowerCase() !== "cash" && clean(customer.name).toLowerCase() !== clean(customerName).toLowerCase()) {
      const error = new Error("Customer id does not match customer name"); error.status = 400; throw error;
    }
    return { id: customer.id, name: customer.name };
  }
  if (!customerName || customerName.toLowerCase() === "cash") return { id: null, name: customerName || "Cash" };
  const candidates = db.query(
    "SELECT id, name FROM customers WHERE trim(name) COLLATE NOCASE = trim(?) COLLATE NOCASE AND branch_id=?",
    [customerName, branchId]
  );
  if (candidates.length > 1) {
    const error = new Error("Multiple customers have this name. Select the customer by ID before recording the sale.");
    error.status = 409; throw error;
  }
  return candidates.length ? { id: candidates[0].id, name: candidates[0].name } : { id: null, name: customerName };
}

function getSale(
id,
branchId
){

return db.get(
`
SELECT *
FROM sales
WHERE id=? AND branch_id=?
LIMIT 1
`,
[id, branchId]
);

}

/* =======================================
   GET SALES
======================================= */

router.get(
"/",
auth,

branchContext,
requireResource("sales"),

(req,res)=>{

try{

const q=
clean(
req.query.q
);

const { limit, page, offset } = getPagination(req.query);

let where="WHERE branch_id=?";

const params=[req.branchId];

if(q){

where=
`
WHERE branch_id=?
AND (
product_name LIKE ?
OR customer_name LIKE ?
)
`;

params.push(
`%${q}%`,
`%${q}%`
);

}

const rows=
db.query(

`
SELECT *
FROM sales
${where}
ORDER BY id DESC
LIMIT ?
OFFSET ?
`,

[
...params,
limit,
offset
]

);

const total=
db.get(

`
SELECT
COUNT(*)
total
FROM sales
${where}
`,

params

)?.total
||
0;

return res.json({

success:true,

data: canViewFinancialDetails(req.user.role)
  ? rows
  : rows.map(({ profit, ...sale }) => sale),

pagination:{

page,

limit,

total

}

});

}
catch(err){

console.error(
"Load sales error:",
err
);

return res
.status(500)
.json({

success:false,

message:
"Failed to load sales"

});

}

}
);

/* =======================================
   SELL
======================================= */

router.post(
"/sell",
auth,

branchContext,
requirePage("products"),
requireResource("sales"),
(req,res)=>{
try{
const id = Number(req.body.id);
const quantity = Number(req.body.quantity);

if (!Number.isSafeInteger(id) || id <= 0) {
  return res.status(400).json({ success: false, message: "Invalid product id" });
}
if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10000) {
  return res.status(400).json({
    success: false,
    message: "Quantity must be a number greater than 0 and no more than 10000"
  });
}

const requestedCustomerName = clean(req.body.customer_name) || "Cash";
const result = db.transaction(() => {
  const fresh = getProduct(id, req.branchId);
  if (!fresh) {
    const error = new Error("Product not found");
    error.status = 404;
    throw error;
  }
  if (Number(fresh.is_active) === 0) {
    const error = new Error("Product unavailable");
    error.status = 400;
    throw error;
  }

  const availableQuantity = Number(fresh.quantity);
  if (!Number.isFinite(availableQuantity) || availableQuantity < quantity) {
    const error = new Error("Insufficient stock");
    error.status = 409;
    throw error;
  }

  const customerIdentity = resolveCustomerIdentity(
    req.body.customer_id,
    requestedCustomerName,
    req.branchId
  );
  const unitPrice = Number(fresh.price);
  const cost = Number(fresh.cost_price);
  if (!Number.isFinite(unitPrice) || !Number.isFinite(cost) || unitPrice < 0 || cost < 0) {
    const error = new Error("Invalid pricing");
    error.status = 409;
    throw error;
  }

  const total = roundMoney(unitPrice * quantity);
  const profit = roundMoney((unitPrice - cost) * quantity);
  const quantityBefore = availableQuantity;
  const quantityAfter = quantityBefore - quantity;
  const stockUpdate = db.run(
    "UPDATE products SET quantity=quantity-? WHERE id=? AND branch_id=? AND quantity>=? AND quantity<=999999",
    [quantity, id, req.branchId, quantity]
  );
  if (stockUpdate.changes !== 1) {
    const error = new Error("Stock changed while recording the sale. Refresh and try again.");
    error.status = 409;
    throw error;
  }

  const info = db.run(
    `
    INSERT INTO sales
    (
      product_id, customer_id, product_name, customer_name,
      quantity, unit_price, total, profit, created_by, branch_id
    )
    VALUES (?,?,?,?,?,?,?,?,?,?)
    `,
    [
      fresh.id,
      customerIdentity.id,
      fresh.name,
      customerIdentity.name,
      quantity,
      unitPrice,
      total,
      profit,
      req.user.id,
      req.branchId
    ]
  );
  recordStockMovement(db, {
    productId: fresh.id,
    branchId: req.branchId,
    productName: fresh.name,
    movementType: "sale_issue",
    quantityDelta: -quantity,
    quantityBefore,
    quantityAfter,
    sourceType: "sale",
    sourceId: info.lastInsertRowid,
    actor: req.user
  });
  return { info, total, profit, name: fresh.name };
}).immediate();

logActivity(req.user, "NEW_SALE", result.name + " x" + quantity, req.ip, req.branchId);
emit(req);
return res.json({
  success: true,
  saleId: result.info.lastInsertRowid,
  total: result.total,
  ...(canViewFinancialDetails(req.user.role) ? { profit: result.profit } : {})
});
} catch(error) {
return res.status(error.status || 500).json({
  success: false,
  message: error.status ? error.message : "Sale failed"
});
}
}
);
router.delete(
"/:id",
auth,

branchContext,
admin,
(req,res)=>{
try{
const id = Number(req.params.id);
if (!Number.isSafeInteger(id) || id <= 0) {
  return res.status(400).json({ success: false, message: "Invalid sale id" });
}

const result = db.transaction(() => {
  const sale = getSale(id, req.branchId);
  if (!sale) return { error: { status: 404, message: "Sale not found" } };
  if (!req.isAdmin && req.user.id !== sale.created_by) {
    return { error: { status: 403, message: "Forbidden" } };
  }

  const quantity = Number(sale.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return { error: { status: 409, message: "Sale quantity is invalid; stock was not changed" } };
  }

  let product = sale.product_id ? getProduct(sale.product_id, req.branchId) : null;
  if (!product) {
    product = db.get(
      "SELECT * FROM products WHERE LOWER(name)=LOWER(?) AND branch_id=? LIMIT 1",
      [sale.product_name, req.branchId]
    );
  }
  if (!product) {
    return {
      error: {
        status: 409,
        message: "The original product no longer exists; the sale was preserved"
      }
    };
  }

  const currentQuantity = Number(product.quantity);
  if (
    !Number.isFinite(currentQuantity) ||
    currentQuantity < 0 ||
    currentQuantity + quantity > 999999
  ) {
    return {
      error: {
        status: 409,
        message: "Restoring this sale would exceed the maximum stock quantity"
      }
    };
  }

  const quantityBefore = currentQuantity;
  const quantityAfter = quantityBefore + quantity;
  const stockUpdate = db.run(
    "UPDATE products SET quantity=quantity+? WHERE id=? AND branch_id=? AND quantity>=0 AND quantity+?<=999999",
    [quantity, product.id, req.branchId, quantity]
  );
  if (stockUpdate.changes !== 1) {
    return {
      error: {
        status: 409,
        message: "Stock changed while deleting the sale. Refresh and try again."
      }
    };
  }

  recordStockMovement(db, {
    productId: product.id,
    branchId: req.branchId,
    productName: product.name,
    movementType: "sale_reversal",
    quantityDelta: quantity,
    quantityBefore,
    quantityAfter,
    sourceType: "sale",
    sourceId: id,
    actor: req.user
  });

  const deletion = db.run("DELETE FROM sales WHERE id=? AND branch_id=?", [id, req.branchId]);
  if (deletion.changes !== 1) {
    const error = new Error("Sale could not be deleted after stock restoration");
    error.status = 409;
    throw error;
  }
  return { productName: sale.product_name };
}).immediate();

if (result.error) {
  return res.status(result.error.status).json({
    success: false,
    message: result.error.message
  });
}
logActivity(req.user, "DELETE_SALE", "Sale " + id + " - " + (result.productName || ""), req.ip, req.branchId);
emit(req);
return res.json({ success: true, message: "Sale deleted successfully" });
} catch(error) {
return res.status(error.status || 500).json({
  success: false,
  message: error.status ? error.message : "Failed to delete sale"
});
}
}
);
module.exports =
router;
