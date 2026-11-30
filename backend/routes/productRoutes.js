const router = require("express").Router();

const db = require("../db");
const auth = require("../middleware/auth");
const admin = require("../middleware/admin");
const logActivity = require("../utils/logger");
const { required, maxLength, isNumber, min, max } = require("../utils/validate");
const { toCents } = require("../utils/money");
const { getPagination } = require("../utils/pagination");
const { canViewFinancialDetails } = require("../utils/rolePolicy");
const { requireResource } = require("../middleware/authorizeResource");

/* ==========================================
   CONFIG
========================================== */

const MAX_NAME_LENGTH=100;

const MAX_LIMIT=500;

/* ==========================================
   HELPERS
========================================== */

function clean(v){

return String(
v || ""
)
.trim();

}

function num(v){

const n=
Number(v);

return isNaN(n)
?0
:n;

}

function money(v){

return Math.max(
0,
num(v)
);

}

function isSafeMoney(v) {
  try {
    return toCents(v) >= 0;
  } catch {
    return false;
  }
}

function qty(v){

return Math.max(

0,

Math.min(
999999,
num(v)
)

);

}

function emit(req){

const io=
req.app.get(
"io"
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
SELECT
id,
name,
barcode,
category,
price,
cost_price,
quantity,
min_quantity
FROM products
WHERE id=?
LIMIT 1
`,

[id]

);

}

function hideCostPriceForStaff(
  product,
  role
) {
  if (canViewFinancialDetails(role)) {
    return product;
  }

  if (Array.isArray(product)) {
    return product.map(
      ({ cost_price, ...safeProduct }) => safeProduct
    );
  }

  if (!product || typeof product !== "object") {
    return product;
  }

  const { cost_price, ...safeProduct } = product;
  return safeProduct;
}

/* ==========================================
   GET PRODUCTS
========================================== */

router.get(
"/",
auth,
requireResource("products"),

(req,res)=>{

try{

const q=
clean(
req.query.q
);

const { limit, page, offset } = getPagination(req.query, { maxLimit: MAX_LIMIT });

let where="";

const params=[];

if(q){

where=
`
WHERE
name LIKE ?
OR barcode LIKE ?
OR category LIKE ?
`;

params.push(
`%${q}%`,
`%${q}%`,
`%${q}%`
);

}

const rows=
db.query(

`
SELECT
id,
name,
barcode,
category,
price,
cost_price,
quantity,
min_quantity
FROM products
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
FROM products
${where}
`,

params

)?.total
||
0;

return res.json({

success:true,

data:hideCostPriceForStaff(rows, req.user.role),

pagination:{

page,
limit,
total

}

});

}
catch(err){

console.error(
"Load products error:",
err
);

return res
.status(500)
.json({

success:false,

message:
"Failed to load products"

});

}

}
);

/* ==========================================
   GET ONE
========================================== */

router.get(
  "/lookup/barcode",
  auth,
  requireResource("products"),
  (req, res) => {
    const barcode = clean(req.query.code);

    if (!barcode) {
      return res.status(400).json({
        success: false,
        message: "Barcode is required"
      });
    }

    try {
      const product = db.get(
        `
        SELECT
          id,
          name,
          barcode,
          category,
          price,
          cost_price,
          quantity,
          min_quantity
        FROM products
        WHERE barcode=?
        LIMIT 1
        `,
        [barcode]
      );

      return res.json({
        success: true,
        data: hideCostPriceForStaff(product || null, req.user.role)
      });
    } catch (err) {
      console.error("Barcode lookup error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to look up barcode"
      });
    }
  }
);

router.get(
"/:id",
auth,
requireResource("products"),

(req,res)=>{

try{

const row=
getProduct(

num(
req.params.id
)

);

if(
!row
){

return res
.status(404)
.json({

success:false,

message:
"Product not found"

});

}

return res.json({

success:true,

data:hideCostPriceForStaff(row, req.user.role)

});

}
catch(err){

console.error(
"Get product error:",
err
);

return res
.status(500)
.json({

success:false,

message:
"Failed to load product"

});

}

}
);

/* ==========================================
   ADD
========================================== */

router.post(
  "/",
  auth,
  admin,
  required("name", "price", "cost_price", "quantity", "min_quantity"),
  maxLength("name", MAX_NAME_LENGTH),
  isNumber("price", "cost_price", "quantity", "min_quantity"),
  min("price", 0),
  min("cost_price", 0),
  min("quantity", 0),
  min("min_quantity", 0),
  (req, res, next) => { // Added next to catch block
    try {
      let {
        name,
        barcode,
        category,
        price,
        cost_price,
        quantity,
        min_quantity
      } = req.body;

      name = clean(name);
      barcode = clean(barcode);
      category = clean(category);
      price = money(price);
      cost_price = money(cost_price);
      quantity = qty(quantity);
      min_quantity = qty(min_quantity);

      if (!isSafeMoney(price) || !isSafeMoney(cost_price)) {
        return res.status(400).json({
          success: false,
          message: "Price and cost price must be valid monetary amounts"
        });
      }

      // Existing validation checks for uniqueness, keep these as they are database-specific logic.
      const exists = db.get(
        `
        SELECT id
        FROM products
        WHERE LOWER(name)=LOWER(?)
        LIMIT 1
        `,
        [name]
      );

      if (exists) {
        return res
          .status(400)
          .json({
            success: false,
            message:
              "Product already exists"
          });
      }

      if (barcode) {
        const bc = db.get(
          `
          SELECT id
          FROM products
          WHERE barcode=?
          LIMIT 1
          `,
          [
            barcode
          ]
        );

        if (bc) {
          return res
            .status(400)
            .json({
              success: false,
              message:
                "Barcode already exists"
            });
        }
      }

      const info = db.run(
        `
        INSERT INTO products
        (
          name,
          barcode,
          category,
          price,
          cost_price,
          quantity,
          min_quantity
        )
        VALUES
        (?,?,?,?,?,?,?)
        `,
        [
          name,
          barcode,
          category,
          price,
          cost_price,
          quantity,
          min_quantity
        ]
      );

      logActivity(
        req.user,
        "ADD_PRODUCT",
        name,
        req.ip
      );

      emit(req);

      return res.json({
        success: true,
        productId:
          info.lastInsertRowid,
        message:
          "Product created successfully"
      });
    } catch (err) {
      // Pass the error to the centralized error handling middleware
      return next(err);
    }
  }
);

/* ==========================================
   UPDATE
========================================== */

router.put(
  "/:id/stock",
  auth,
  admin,
  required("quantity"),
  isNumber("quantity"),
  min("quantity", 1),
  max("quantity", 999999),
  (req, res) => {
    const id = Number(req.params.id);
    const amount = num(req.body.quantity);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid product id"
      });
    }

    const product = getProduct(id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found"
      });
    }

    try {
      const update = db.run(
        `
        UPDATE products
        SET quantity=quantity+?
        WHERE id=? AND quantity+?<=999999
        `,
        [amount, id, amount]
      );

      if (!update.changes) {
        const current = getProduct(id);
        return res.status(current ? 400 : 404).json({
          success: false,
          message: current
            ? "Stock quantity cannot exceed 999999"
            : "Product not found"
        });
      }

      const updatedProduct = getProduct(id);

      logActivity(req.user, "ADD_PRODUCT_STOCK", `${product.name} +${amount}`, req.ip);
      emit(req);

      return res.json({
        success: true,
        quantity: updatedProduct.quantity,
        message: "Stock increased successfully"
      });
    } catch (err) {
      console.error("Update product stock error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to update product stock"
      });
    }
  }
);

router.put(
"/:id",
auth,
admin,
required("name", "price", "cost_price", "min_quantity"),
maxLength("name", MAX_NAME_LENGTH),
isNumber("price", "cost_price", "min_quantity"),
min("price", 0),
min("cost_price", 0),
min("min_quantity", 0),
max("min_quantity", 999999),

(req,res)=>{

try{

const id=
num(
req.params.id
);

const old=
getProduct(
id
);

if(
!old
){

return res
.status(404)
.json({

success:false,

message:
"Product not found"

});

}

let{
name,
barcode,
category,
price,
cost_price,
min_quantity
}=req.body;

name=
clean(
name
);

barcode=
clean(
barcode
);

if (!isSafeMoney(price) || !isSafeMoney(cost_price)) {
  return res.status(400).json({
    success: false,
    message: "Price and cost price must be valid monetary amounts"
  });
}

if(
name.length>
MAX_NAME_LENGTH
){

return res
.status(400)
.json({

success:false,

message:
"Name too long"

});

}

const dup=
db.get(

`
SELECT id
FROM products
WHERE LOWER(name)=LOWER(?)
AND id<>?
LIMIT 1
`,

[
name,
id
]

);

if(
dup
){

return res
.status(400)
.json({

success:false,

message:
"Product already exists"

});

}

const duplicateBarcode=
db.get(

`
SELECT id
FROM products
WHERE barcode=?
AND id<>?
LIMIT 1
`,

[
barcode,
id
]

);

if(
barcode &&
duplicateBarcode
){

return res
.status(400)
.json({

success:false,

message:
"Barcode already exists"

});

}

db.run(

`
UPDATE products
SET
name=?,
barcode=?,
category=?,
price=?,
cost_price=?,
min_quantity=?
WHERE id=?
`,

[
name,
barcode,
clean(
category
),
money(
price
),
money(
cost_price
),
qty(
min_quantity
),
id
]

);

logActivity(
req.user,
"UPDATE_PRODUCT",
name,
req.ip
);

emit(req);

return res.json({

success:true,

message:
"Product updated successfully"

});

}
catch(err){

console.error(
"Update product error:",
err
);

return res
.status(500)
.json({

success:false,

message:
"Failed to update product"

});

}

}
);

/* ==========================================
   DELETE
========================================== */

router.delete(
  "/:id",
  auth,
  admin,
  (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid product id"
      });
    }

    const product = getProduct(id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found"
      });
    }

    try {
      const remove = db.transaction(() => {
        const history = db.get(
          `
          SELECT
            EXISTS(SELECT 1 FROM sales WHERE product_id=? OR LOWER(product_name)=LOWER(?)) AS has_sales,
            EXISTS(SELECT 1 FROM purchases WHERE product_id=? OR LOWER(product_name)=LOWER(?)) AS has_purchases
          `,
          [id, product.name, id, product.name]
        );

        if (history.has_sales || history.has_purchases) {
          return false;
        }

        db.run("DELETE FROM products WHERE id=?", [id]);
        return true;
      }).immediate;

      if (!remove()) {
        return res.status(409).json({
          success: false,
          message: "Cannot delete a product with sales or purchase history"
        });
      }

      logActivity(req.user, "DELETE_PRODUCT", product.name, req.ip);
      emit(req);

      return res.json({
        success: true,
        message: "Product deleted successfully"
      });
    } catch (err) {
      console.error("Delete product error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to delete product"
      });
    }
  }
);

module.exports=
router;
