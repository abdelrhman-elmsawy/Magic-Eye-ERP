import {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  Search,
  Plus,
  Trash2,
  Printer,
  ShoppingBag,
  Truck,
  Wallet,
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Boxes
} from "lucide-react";

import {
 num
}
from "../utils/numbers";

import {
 money
}
from "../utils/money";

import {
 formatDate
}
from "../utils/dates";
import PageHeader from "./ui/PageHeader";
import StatCard from "./ui/StatCard";
import { canViewFinancialDetails } from "../utils/permissions";
import useAccessibleDialog from "../hooks/useAccessibleDialog";

/* ===========================
HELPERS
=========================== */

const currency =
new Intl.NumberFormat(
"en-US",
{
style:"currency",
currency:"EGP"
}
);

const formatter=
new Intl.DateTimeFormat(
"en-US",
{
dateStyle:"medium",
timeStyle:"short"
}
);

/* ===========================
INSIDE COMPONENT
=========================== */

export default function Purchases({
  user,
  purchases = [],
  suppliers = [],
  addPurchase,
  deletePurchase,
  initialSearch = ""
}) {
const [search, setSearch] = useState(initialSearch);
useEffect(() => {
  setSearch(initialSearch);
}, [initialSearch]);
const [filter, setFilter] = useState("all");
const [page, setPage] = useState(1);
const [open, setOpen] = useState(false);
const { dialogRef, titleId } = useAccessibleDialog(open, () => setOpen(false));
const [loading, setLoading] = useState(false);
const [form, setForm] = useState({ supplier_id: "", product_name: "", quantity: "", cost_price: "", price: "" });
const limit = 10;
const isAdmin = ["admin", "owner", "superadmin"].includes(user?.role);
const canViewFinancial = canViewFinancialDetails(user?.role);

const dates=
useMemo(()=>{

const today=
new Date()
.toISOString()
.slice(
0,
10
);

return{

today,

month:
today.slice(
0,
7
)

};

},[]);

const{
today,
month
}=dates;

  /* ===========================
FILTER
=========================== */

const filtered=
useMemo(()=>{

const q=
search
.trim()
.toLowerCase();

let rows=

purchases.filter(
x=>

String(
x.product_name||
""
)

.toLowerCase()

.includes(
q
)

||

String(
x.supplier_name||
""
)

.toLowerCase()

.includes(
q
)

);

if(
filter==="today"
){

rows=
rows.filter(

x=>

String(
x.created_at||
""
)

.slice(
0,
10
)

===

today

);

}

if(
filter==="month"
){

rows=
rows.filter(

x=>

String(
x.created_at||
""
)

.slice(
0,
7
)

===

month

);

}

return rows;

},[
purchases,
search,
filter,
today,
month
]);

/* ===========================
ROWS
=========================== */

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

const pages = Math.max(1, Math.ceil(filtered.length / limit));

/* ===========================
ESTIMATION
=========================== */

const estimated=
useMemo(

()=>

num(
form.quantity
)

*

num(
form.cost_price
)

,

[
form.quantity,
form.cost_price
]

);

/* ===========================
SAVE
=========================== */

async function save(){

if(
!form.supplier_id
){

alert(
"Supplier required"
);

return;

}

if(
!form.product_name
.trim()
){

alert(
"Product required"
);

return;

}

if(
num(
form.quantity
)<=0
){

alert(
"Invalid quantity"
);

return;

}

if(
num(
form.cost_price
)<=0
){

alert(
"Invalid cost"
);

return;

}

if(
num(
form.price
)<=0
){

alert(
"Invalid selling price"
);

return;

}

try{

setLoading(
true
);

const result = await addPurchase?.(
form
);

if (!result?.success) {
  return;
}

resetForm();

setOpen(
false
);

}
finally{

setLoading(
false
);

}

}

  /* =====================================
     STATS
  ===================================== */

  const stats =
    useMemo(() => {
      return {
        totalCost:
          filtered.reduce(
            (s, x) =>
              s +
              num(
                x.total
              ),
            0
          ),

        qty:
          filtered.reduce(
            (s, x) =>
              s +
              num(
                x.quantity
              ),
            0
          ),

        suppliers:
          new Set(
            filtered.map(
              (x) =>
                x.supplier_name
            )
          ).size
      };
    }, [filtered]);

  /* =====================================
     HELPERS
  ===================================== */

  function resetForm() {
    setForm({
      supplier_id: "",
      product_name: "",
      quantity: "",
      cost_price: "",
      price: ""
    });
  }

  async function remove(id) {
    const ok =
      window.confirm(
        "Delete purchase?"
      );

    if (!ok)
      return;

    await deletePurchase?.(
      id
    );
  }

  /* =====================================
     UI
  ===================================== */

  return (
    <div className="app-page">

      <PageHeader
        title="Purchases"
        description="Supplier buying & stock management"
        actions={
          <span className="px-4 py-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-sm flex items-center gap-2">
            <Sparkles size={14} />
            Live Inventory Input
          </span>
        }
      />

      {/* STATS */}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <StatCard
          title="Total Cost"
          value={money(
            stats.totalCost
          )}
          icon={
            <Wallet size={20} />
          }
        />

        <StatCard
          title="Invoices"
          value={
            filtered.length
          }
          icon={
            <ShoppingBag size={20} />
          }
        />

        <StatCard
          title="Units"
          value={
            stats.qty
          }
          icon={
            <Boxes size={20} />
          }
        />

        <StatCard
          title="Suppliers"
          value={
            stats.suppliers
          }
          icon={
            <Truck size={20} />
          }
        />

      </div>

      {/* TOOLBAR */}

      <div className="app-toolbar p-4 grid md:grid-cols-4 gap-3">

        <input
          value={search}
          onChange={(e) =>
            setSearch(
              e.target.value
            )
          }
          placeholder="Search purchases..."
          className="md:col-span-2 h-11 rounded-2xl bg-slate-950 border border-white/10 px-4"
        aria-label="Search purchases..." />

        <select
          aria-label="Filter purchases"
          value={filter}
          onChange={(e) =>
            setFilter(
              e.target.value
            )
          }
          className="h-11 rounded-2xl bg-slate-950 border border-white/10 px-4"
        >
          <option value="all">
            All Time
          </option>
          <option value="today">
            Today
          </option>
          <option value="month">
            This Month
          </option>
        </select>

        <div className="flex gap-2">

          <button
            onClick={() =>
              window.print()
            }
            aria-label="Print purchases"
            className="flex-1 h-11 rounded-2xl bg-white/10 flex items-center justify-center gap-2"
          >
            <Printer size={16} />
            Print
          </button>

          {isAdmin && (
            <button
              onClick={() =>
                setOpen(true)
              }
              aria-label="Add purchase"
              className="flex-1 h-11 rounded-2xl bg-indigo-600 flex items-center justify-center gap-2"
            >
              <Plus size={16} />
              Add Purchase
            </button>
          )}

        </div>

      </div>

      {/* TABLE */}

      <div className="app-table-surface">
        <div className="overflow-auto">
        <table className="app-data-table min-w-[1000px]">

          <thead className="bg-white/5 text-left">
            <tr>
              <th className="p-4">Supplier</th>
              <th className="p-4">Product</th>
              <th className="p-4">Qty</th>
              {canViewFinancial && <th className="p-4">Total</th>}
              <th className="p-4">Date</th>
              <th className="p-4">Actions</th>
            </tr>
          </thead>

          <tbody>

            {rows.map(
              (item) => (
                <tr
                  key={
                    item.id
                  }
                  className="border-t border-white/5"
                >
                  <td className="p-4">
                    {
                      item.supplier_name
                    }
                  </td>

                  <td className="p-4">
                    {
                      item.product_name
                    }
                  </td>

                  <td className="p-4">
                    {
                      item.quantity
                    }
                  </td>

                  {canViewFinancial && <td className="p-4 font-semibold">
                    {money(item.total)}
                  </td>}

                  <td className="p-4 text-slate-400">
                    {formatDate(
                      item.created_at
                    )}
                  </td>

                  <td className="p-4">

                    {isAdmin && (
                      <button
                        onClick={() =>
                          remove(
                            item.id
                          )
                        }
                        className="p-2 rounded-xl bg-red-500/10 text-red-400"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}

                  </td>

                </tr>
              )
            )}

          </tbody>

        </table>
        </div>
      </div>

      {/* PAGINATION */}

      {pages > 1 && (
      <div className="flex justify-center gap-3">

        <button
          disabled={page === 1}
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
      )}

      {open && (
        <div className="app-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={(event) => event.stopPropagation()} onSubmit={(event) => { event.preventDefault(); save(); }} className="app-dialog-panel w-full max-w-xl space-y-4 rounded-3xl border border-white/10 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 id={titleId} className="text-xl font-bold">Record purchase</h2>
              <button type="button" aria-label="Close purchase dialog" onClick={() => setOpen(false)} className="rounded-xl p-2 text-slate-400 hover:bg-white/10"><X size={18} /></button>
            </div>
            <select required aria-label="Purchase supplier" value={form.supplier_id} onChange={(event) => setForm({ ...form, supplier_id: event.target.value })} className="h-11 w-full rounded-xl border border-white/10 bg-slate-950 px-3">
              <option value="">Choose supplier</option>
              {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
            </select>
            <input required value={form.product_name} onChange={(event) => setForm({ ...form, product_name: event.target.value })} placeholder="Product name or model" className="h-11 w-full rounded-xl border border-white/10 bg-slate-950 px-3" aria-label="Product name or model" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input required type="number" min="1" step="any" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} placeholder="Quantity" className="h-11 rounded-xl border border-white/10 bg-slate-950 px-3" aria-label="Quantity" />
              <input required type="number" min="0.01" step="0.01" value={form.cost_price} onChange={(event) => setForm({ ...form, cost_price: event.target.value })} placeholder="Unit cost" className="h-11 rounded-xl border border-white/10 bg-slate-950 px-3" aria-label="Unit cost" />
              <input required type="number" min="0.01" step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} placeholder="Selling price" className="h-11 rounded-xl border border-white/10 bg-slate-950 px-3" aria-label="Selling price" />
            </div>
            <p className="text-sm text-slate-400">Purchase total: {money(estimated)}</p>
            <button disabled={loading} type="submit" className="h-11 w-full rounded-xl bg-indigo-600 font-semibold disabled:opacity-60">{loading ? "Saving..." : "Save purchase and update stock"}</button>
          </form>
        </div>
      )}

    </div>
  );
}

