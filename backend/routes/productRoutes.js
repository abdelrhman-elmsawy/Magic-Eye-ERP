const router = require("express").Router();

const db = require("../db");
const auth = require("../middleware/auth");
const admin = require("../middleware/admin");
const logActivity = require("../utils/logger");
const { required, maxLength, isNumber, min, max } = require("../utils/validate");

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

/* ==========================================
   GET PRODUCTS
========================================== */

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

limit=
Math.max(
1,
Math.min(
MAX_LIMIT,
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

data:rows,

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
"/:id",
auth,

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

data:row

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
"/:id",
auth,
admin,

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

module.exports=
router;
