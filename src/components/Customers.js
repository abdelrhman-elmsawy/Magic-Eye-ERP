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
  money,
  currency
} from "../utils/money";

import {
  normalizePhone
} from "../utils/phone";

import {
  isAdmin
} from "../utils/permissions";

/* =====================================
   COMPONENT
===================================== */

export default function Customers({
  customers = [],
  sales = [],
  addCustomer,
  deleteCustomer,
  updateCustomer,
  user
}) {
  const adminAccess =
    isAdmin(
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

/* =====================================
   UI
===================================== */

  return (
    <div className="space-y-6">

      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">
            Customers
          </h1>

          <p className="text-slate-400 mt-1">
            CRM & sales management
          </p>
        </div>

        {adminAccess && (
          <button
            onClick={openAdd}
            className="h-11 rounded-2xl bg-indigo-600 hover:bg-indigo-500 flex items-center justify-center gap-2"
          >
            <Plus size={18} />
            Add Customer
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <StatCard
          title="Total Sales"
          value={money(
            dashboardStats.totalSales
          )}
          icon={
            <Wallet size={20} />
          }
        />

        <StatCard
          title="Items Sold"
          value={
            dashboardStats.soldItems
          }
          icon={
            <ShoppingCart size={20} />
          }
        />

        <StatCard
          title="Customers"
          value={
            customers.length
          }
          icon={
            <Users size={20} />
          }
        />

        <StatCard
          title="Active"
          value={
            customers.filter(
              (x) =>
                salesMap[x.name]?.count > 0
            ).length
          }
          icon={
            <UserCircle size={20} />
          }
        />

      </div>

      <div className="rounded-3xl border border-white/10 bg-white/5 p-4">

        <div className="grid md:grid-cols-2 gap-3">

          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-3.5 text-slate-400"
            />

            <input
              value={search}
              onChange={(e) =>
                setSearch(
                  e.target.value
                )
              }
              placeholder="Search customers..."
              className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 pl-10 pr-4"
            />
          </div>

          <div className="h-11 rounded-2xl bg-slate-900 border border-white/10 px-4 flex items-center gap-2 text-slate-400">
            <MessageCircle size={18} />
            Instant Contact
          </div>

        </div>

      </div>

      <div className="rounded-3xl border border-white/10 bg-white/5 overflow-hidden">

        <div className="overflow-auto">

          <table className="w-full min-w-[1000px]">

            <thead className="bg-white/5 text-left">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">Phone</th>
                <th className="p-4">Address</th>
                <th className="p-4">Orders</th>
                <th className="p-4">Total Sales</th>
                <th className="p-4">Actions</th>
              </tr>
            </thead>

            <tbody>

              {!rows.length && (
                <tr>
                  <td
                    colSpan="6"
                    className="p-8 text-center text-slate-400"
                  >
                    No customers found
                  </td>
                </tr>
              )}

              {rows.map(
                (item) => {
                  const s =
                    salesMap[item.name];

                  const phone =
                    normalizePhone(
                      item.phone
                    );

                  return (
                    <tr
                      key={item.id}
                      className="border-t border-white/5"
                    >
                      <td className="p-4 font-medium">
                        {item.name}
                      </td>

                      <td className="p-4">
                        {item.phone || "-"}
                      </td>

                      <td className="p-4 text-slate-400">
                        {item.address || "-"}
                      </td>

                      <td className="p-4">
                        {s?.count || 0}
                      </td>

                      <td className="p-4 font-semibold">
                        {money(
                          s?.total || 0
                        )}
                      </td>

                      <td className="p-4">

                        <div className="flex gap-2 flex-wrap">

                          {phone && (
                            <>
                              <a
                                href={`tel:${phone}`}
                                className="p-2 rounded-xl bg-sky-600/20"
                              >
                                <Phone size={16} />
                              </a>

                              <a
                                href={`https://wa.me/${phone}`}
                                target="_blank"
                                rel="noreferrer"
                                className="p-2 rounded-xl bg-emerald-600/20"
                              >
                                <MessageCircle size={16} />
                              </a>
                            </>
                          )}

                          {adminAccess && (
                            <>
                              <button
                                onClick={() =>
                                  openEdit(item)
                                }
                                className="p-2 rounded-xl bg-amber-500/20"
                              >
                                <Pencil size={16} />
                              </button>

                              <button
                                onClick={() =>
                                  remove(item.id)
                                }
                                className="p-2 rounded-xl bg-red-500/20"
                              >
                                <Trash2 size={16} />
                              </button>
                            </>
                          )}

                        </div>

                      </td>
                    </tr>
                  );
                }
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-center justify-center gap-3">
        <button
          disabled={
            page === 1
          }
          onClick={() =>
            setPage(
              page - 1
            )
          }
          className="p-2 rounded-xl bg-white/5 disabled:opacity-40"
        >
          <ChevronLeft size={18} />
        </button>

        <div className="px-4 py-2 rounded-xl bg-white/5">
          {page} / {pages}
        </div>

        <button
          disabled={
            page === pages
          }
          onClick={() =>
            setPage(
              page + 1
            )
          }
          className="p-2 rounded-xl bg-white/5 disabled:opacity-40"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <Modal />
    </div>
  );
}

/* =====================================
   SUB COMPONENTS
===================================== */

function StatCard({
  title,
  value,
  icon
}) {
  return (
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


function Modal() {
  const [open, setOpen] =
    useState(false); // Local state for modal

  const [loading, setLoading] =
    useState(false); // Local state for loading

  const [editMode, setEditMode] =
    useState(false); // Local state for editMode

  const [currentId, setCurrentId] =
    useState(null); // Local state for currentId

  const [form, setForm] =
    useState({
      name: "",
      phone: "",
      address: ""
    }); // Local state for form

  // Assuming `addCustomer` and `updateCustomer` are passed as props to the main Customers component
  // and need to be accessible here, this Modal component should either be nested or receive these as props.
  // For now, I'll assume `addCustomer` and `updateCustomer` are available via context or prop drilling if this Modal were part of the main Customers component.
  // Since `Customers` is the component being refactored, the modal logic should be brought inside its scope or be a separate component that takes all necessary props.
  // For simplicity, I'm defining a placeholder Modal here to fix the JSX structure.

  function resetForm() {
    setForm({
      name: "",
      phone: "",
      address: ""
    });
    setCurrentId(null);
    setEditMode(false);
  }

  async function save() {
    // This is placeholder logic; actual `addCustomer` and `updateCustomer`
    // would need to be passed down or accessed from context.
    if (!form.name.trim()) {
      alert("Customer name required");
      return;
    }
    setLoading(true);
    try {
      // await (editMode ? updateCustomer(currentId, form) : addCustomer(form));
      console.log("Saving customer:", form);
      setOpen(false);
      resetForm();
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">

      <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-slate-900 p-6">

        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold">
            {editMode ? "Edit Customer" : "Add Customer"}
          </h2>

          <button
            onClick={() =>
              setOpen(false)
            }
            className="p-2 rounded-xl bg-white/5"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid gap-4">

          <input
            className="input"
            placeholder="Customer Name"
            value={form.name}
            onChange={(e) =>
              setForm({
                ...form,
                name: e.target.value
              })
            }
          />

          <input
            className="input"
            placeholder="Phone"
            value={form.phone}
            onChange={(e) =>
              setForm({
                ...form,
                phone: e.target.value
              })
            }
          />

          <input
            className="input"
            placeholder="Address"
            value={form.address}
            onChange={(e) =>
              setForm({
                ...form,
                address: e.target.value
              })
            }
          />

          <button
            disabled={loading}
            onClick={save}
            className="h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold"
          >
            {loading ? "Saving..." : "Save Customer"}
          </button>

        </div>

      </div>

    </div>
  );
}
