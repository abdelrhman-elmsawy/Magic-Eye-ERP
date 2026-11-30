const router =
  require("express").Router();

const db =
  require("../db");

const auth =
  require("../middleware/auth");

const admin =
  require("../middleware/admin");

const logActivity =
  require("../utils/logger");
const { roundMoney } = require("../utils/money");

/* =======================================
   HELPERS
======================================= */

function clean(v) {
  return String(v || "").trim();
}

function canViewProfit(role) {
  return ["admin", "owner", "superadmin", "manager"].includes(
    String(role || "").trim().toLowerCase()
  );
}

function num(v) {
  const n =
    Number(v);

  return isNaN(n)
    ? 0
    : n;
}

function emit(req) {

  const io =
    req.app.get(
      "io"
    );

  io?.emit(
    "salesUpdated"
  );

  io?.emit(
    "productsUpdated"
  );

  io?.emit(
    "dashboardUpdated"
  );

}

function getProduct(
  id
){

return db.get(
`
SELECT *
FROM products
WHERE id=?
LIMIT 1
`,
[id]
);

}

function resolveCustomerIdentity(rawId, customerName) {
  const suppliedId = rawId !== undefined && rawId !== null && rawId !== "";
  if (suppliedId) {
    const id = Number(rawId);
    if (!Number.isSafeInteger(id) || id <= 0) { const error = new Error("Invalid customer id"); error.status = 400; throw error; }
    const customer = db.get("SELECT id, name FROM customers WHERE id=? LIMIT 1", [id]);
    if (!customer) { const error = new Error("Customer not found"); error.status = 404; throw error; }
    if (customerName && customerName.toLowerCase() !== "cash" && clean(customer.name).toLowerCase() !== clean(customerName).toLowerCase()) {
      const error = new Error("Customer id does not match customer name"); error.status = 400; throw error;
    }
    return { id: customer.id, name: customer.name };
  }
  if (!customerName || customerName.toLowerCase() === "cash") return { id: null, name: customerName || "Cash" };
  const candidates = db.query(
    "SELECT id, name FROM customers WHERE trim(name) COLLATE NOCASE = trim(?) COLLATE NOCASE",
    [customerName]
  );
  if (candidates.length > 1) {
    const error = new Error("Multiple customers have this name. Select the customer by ID before recording the sale.");
    error.status = 409; throw error;
  }
  return candidates.length ? { id: candidates[0].id, name: candidates[0].name } : { id: null, name: customerName };
}

function getSale(
id
){

return db.get(
`
SELECT *
FROM sales
WHERE id=?
LIMIT 1
`,
[id]
);

}

/* =======================================
   GET SALES
======================================= */

router.get(
"/",
auth,

(req,res)=>{

try{

const q=
clean(
req.query.q
);

let limit=
num(
req.query.limit
)
||100;

let page=
num(
req.query.page
)
||1;

/* validate */

limit=
Math.max(
1,
Math.min(
500,
limit
)
);

page=
Math.max(
1,
page
);

const offset=
(page-1)
*
limit;

let where="";

const params=[];

if(q){

where=
`
WHERE
product_name LIKE ?
OR customer_name LIKE ?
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

data: canViewProfit(req.user.role)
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

(req,res)=>{

try{

const id=
num(
req.body.id
);

const quantity =
  Number(req.body.quantity);

if (
  !Number.isFinite(quantity) ||
  quantity <= 0 ||
  quantity > 10000
) {
  return res.status(400).json({
    success: false,
    message: "Quantity must be a number greater than 0 and no more than 10000"
  });
}

const requestedCustomerName = clean(req.body.customer_name) || "Cash";
const customerIdentity = resolveCustomerIdentity(req.body.customer_id, requestedCustomerName);
const customer = customerIdentity.name;

const item=
getProduct(
id
);

if(
!item
){

return res
.status(404)
.json({

success:false,

message:
"Product not found"

});

}

if(

Number(
item.is_active
)===0

){

return res
.status(400)
.json({

success:false,

message:
"Product unavailable"

});

}

const trx=
db.transaction(
()=>{

const fresh=
getProduct(
id
);

if(

num(
fresh.quantity
)
<
quantity

){

throw new Error(
"Insufficient stock"
);

}

const unitPrice=
num(
fresh.price
);

const cost=
num(
fresh.cost_price
);

if(

unitPrice<0 ||

cost<0

){

throw new Error(
"Invalid pricing"
);

}

const total = roundMoney(unitPrice * quantity);

const profit = roundMoney((unitPrice - cost) * quantity);

db.run(

`
UPDATE products
SET quantity=
quantity-?
WHERE id=?
`,

[
quantity,
id
]

);

const info=
db.run(

`
INSERT INTO sales
(
product_id,
customer_id,
product_name,
customer_name,
quantity,
unit_price,
total,
profit,
created_by
)

VALUES
(?,?,?,?,?,?,?,?,?)
`,

[
fresh.id,
customerIdentity.id,
fresh.name,
customer,
quantity,
unitPrice,
total,
profit,
req.user.id
]

);

return{

info,

total,

profit,

name:
fresh.name

};

}

);

const result=
trx.immediate();

logActivity(

req.user,

"NEW_SALE",

`${result.name} x${quantity}`,

req.ip

);

emit(req);

return res
.json({

success:true,

saleId:
result.info
.lastInsertRowid,

total:
result.total,

...(canViewProfit(req.user.role)
  ? { profit: result.profit }
  : {})

});

}
catch(err){

console.error(
"Sale error:",
err
);

return res
.status(err.status || 400)
.json({

success:false,

message:
err.message
||
"Sale failed"

});

}

}

);

/* =======================================
   DELETE SALE
======================================= */

router.delete(
"/:id",
auth,
admin,

(req,res)=>{

try{

const id=
num(
req.params.id
);

const sale=
getSale(
id
);

if(
!sale
){

return res
.status(404)
.json({

success:false,

message:
"Sale not found"

});

}

const canDelete=

req.isAdmin ||

req.user.id===
sale.created_by;

if(
!canDelete
){

return res
.status(403)
.json({

success:false,

message:
"Forbidden"

});

}

const trx=
db.transaction(
()=>{

if(
sale.product_id
){

db.run(

`
UPDATE products
SET quantity=
quantity+?
WHERE id=?
`,

[
num(
sale.quantity
),
sale.product_id
]

);

}

db.run(

`
DELETE
FROM sales
WHERE id=?
`,

[id]

);

}

);

trx();

logActivity(

req.user,

"DELETE_SALE",

`Sale ${id}`,

req.ip

);

emit(req);

return res
.json({

success:true,

message:
"Sale deleted successfully"

});

}
catch(err){

console.error(
"Delete sale error:",
err
);

return res
.status(500)
.json({

success:false,

message:
"Failed to delete sale"

});

}

}

);

module.exports =
router;
