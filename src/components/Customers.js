import {
  useEffect,
  useMemo,
  useState,
  useCallback
} from "react";

import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Phone,
  MessageCircle,
  Users,
  ShoppingCart,
  Wallet,
  X,
  ChevronLeft,
  ChevronRight,
  UserCircle
} from "lucide-react";

import {
 money
}
from "../utils/money";

import {
 normalizePhone
}
from "../utils/phone";

/* =====================================
   HELPERS
===================================== */

const currency =
new Intl.NumberFormat(
"en-US",
{
style:"currency",
currency:"EGP"
}
);

function Card({
title,
value,
icon
}){

return(

<div className="rounded-3xl border border-white/10 bg-white/5 p-5">

<div className="flex items-center justify-between">

<div>

<p className="text-sm text-slate-400">

{title}

</p>

<h3 className="text-2xl font-bold mt-2">

{value}

</h3>

</div>

<div className="w-12 h-12 rounded-2xl bg-indigo-600/20 flex items-center justify-center">

{icon}

</div>

</div>

</div>

);

}

/* =====================================
   COMPONENT
===================================== */

export default function Customers({

customers=[],
sales=[],
addCustomer,
deleteCustomer,
updateCustomer,
user

}){

const isAdmin=
[
"admin",
"owner",
"superadmin"
]
.includes(
user?.role
);

const limit=10;

const[
search,
setSearch
]=
useState("");

const[
page,
setPage
]=
useState(1);

const[
open,
setOpen
]=
useState(false);

const[
editMode,
setEditMode
]=
useState(false);

const[
loading,
setLoading
]=
useState(false);

const[
currentId,
setCurrentId
]=
useState(null);

const[
form,
setForm
]=
useState({

name:"",
phone:"",
address:""

});

/* =====================================
UPDATE FIELD
===================================== */

const updateField=
useCallback(

(
key,
value
)=>{

setForm(
prev=>({

...prev,

[key]:
value

})
);

},

[]

);

/* =====================================
SALES MAP
===================================== */

const salesMap=
useMemo(()=>{

const map={};

sales.forEach(
item=>{

const key=
String(
item.customer_name
||
""
)
.trim();

if(!key)
return;

if(
!map[key]
){

map[key]={

count:0,

total:0

};

}

map[key]
.count+=1;

map[key]
.total+=
Number(
item.total
||
0
);

}
);

return map;

},[
sales
]);

/* =====================================
STATS
===================================== */

const dashboardStats=
useMemo(()=>({

totalSales:
sales.reduce(

(sum,x)=>

sum+

Number(
x.total
||
0
),

0

),

soldItems:
sales.reduce(

(sum,x)=>

sum+

Number(
x.quantity
||
0
),

0

)

}),[
sales
]);

/* =====================================
FILTER
===================================== */

const filtered=
useMemo(()=>{

const q=

search
.trim()
.toLowerCase();

return customers.filter(

item=>

String(
item.name
||
""
)

.toLowerCase()

.includes(
q
)

||

String(
item.phone
||
""
)

.includes(
search
)

||

String(
item.address
||
""
)

.toLowerCase()

.includes(
q
)

);

},[
customers,
search
]);

useEffect(()=>{

setPage(
1
);

},[
search
]);

const pages=
Math.max(

1,

Math.ceil(

filtered.length
/
limit

)

);

const rows=
useMemo(

()=>

filtered.slice(

(page-1)
*
limit,

page
*
limit

)

,

[
filtered,
page
]

);

/* =====================================
FORM
===================================== */

function resetForm(){

setForm({

name:"",
phone:"",
address:""

});

}

function openAdd(){

resetForm();

setEditMode(
false
);

setCurrentId(
null
);

setOpen(
true
);

}

function openEdit(
item
){

setEditMode(
true
);

setCurrentId(
item.id
);

setForm({

name:
item.name
||
"",

phone:
item.phone
||
"",

address:
item.address
||
""

});

setOpen(
true
);

}

async function save(){

if(
!form.name
.trim()
){

alert(
"Customer name required"
);

return;

}

try{

setLoading(
true
);

if(
editMode
){

await updateCustomer?.(

currentId,

form

);

}
else{

await addCustomer?.(
form
);

}

setOpen(
false
);

resetForm();

}
finally{

setLoading(
false
);

}

}

async function remove(
id
){

const ok=
window.confirm(
"Delete customer?"
);

if(
!ok
)
return;

await deleteCustomer?.(
id
);

}

/* بقية JSX كما هي بدون تغيير */

return (
<div className="space-y-6">

{/* استخدم */}
<Card
title="Sales"
value={money(
dashboardStats.totalSales
)}
icon={
<Wallet size={20}/>
}
/>

<Card
title="Items Sold"
value={
dashboardStats.soldItems
}
icon={
<ShoppingCart size={20}/>
}
/>

{/* رابط واتساب */}

<a
href={`https://wa.me/${normalizePhone(item.phone)}`}
target="_blank"
rel="noreferrer"
>

<MessageCircle size={16}/>

</a>

</div>
);

}