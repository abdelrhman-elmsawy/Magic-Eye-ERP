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

import { isAdmin, isOperationsAdmin, canAccessResource } from "../utils/permissions";

import {
  getUnlinkedCustomerHistory
} from "../services/customerService";

import PageHeader from "./ui/PageHeader";
import SavedSearches from "./SavedSearches";
import BulkSelectionToolbar from "./BulkSelectionToolbar";
import { getSelectedRows } from "../../shared/bulkExport.mjs";
import { exportRowsToCsv } from "../utils/exportSelectedRows";
import useAccessibleDialog from "../hooks/useAccessibleDialog";

/* =====================================
   COMPONENT
===================================== */

export default function Customers({
  customers = [],
  sales = [],
  addCustomer,
  deleteCustomer,
  updateCustomer,
  linkCustomerHistory,
  user,
  initialSearch = "",
  branchId = null
}) {
  const isArabic = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  const isFullAdmin = isAdmin(user?.role);
  const adminAccess = isOperationsAdmin(user?.role);
  const canAddCustomer = canAccessResource(user?.role, "customers");
  const canExportCustomers = canAccessResource(user?.role, "customers");

const limit=10;

const[
search,
setSearch
]=
useState(initialSearch);

useEffect(() => {
  setSearch(initialSearch);
}, [initialSearch]);

const[
page,
setPage
]=
useState(1);
const [selectedIds, setSelectedIds] = useState([]);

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

const [unlinkedHistory, setUnlinkedHistory] = useState([]);
const [historySelections, setHistorySelections] = useState({});
const [historyLoading, setHistoryLoading] = useState(false);
const [historyBusyKey, setHistoryBusyKey] = useState("");

const refreshUnlinkedHistory = useCallback(async () => {
  if (!isFullAdmin) return;
  setHistoryLoading(true);
  try {
    const rows = await getUnlinkedCustomerHistory();
    setUnlinkedHistory(Array.isArray(rows) ? rows : []);
  } catch {
    setUnlinkedHistory([]);
  } finally {
    setHistoryLoading(false);
  }
}, [isFullAdmin]);

useEffect(() => {
  refreshUnlinkedHistory();
}, [refreshUnlinkedHistory]);

async function linkHistoryRecord(record) {
  const key = `${record.source}:${record.id}`;
  const selectedId = historySelections[key] ||
    (record.candidate_customers?.length === 1
      ? String(record.candidate_customers[0].id)
      : "");
  if (!selectedId || !linkCustomerHistory) return;
  setHistoryBusyKey(key);
  try {
    const result = await linkCustomerHistory({
      source: record.source,
      record_id: record.id,
      customer_id: selectedId
    });
    if (result?.success) {
      setUnlinkedHistory((current) =>
        current.filter((item) => !(item.source === record.source && item.id === record.id))
      );
    }
  } finally {
    setHistoryBusyKey("");
  }
}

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

const salesMap = useMemo(() => {
  const map = {};
  sales.forEach((item) => {
    if (!item.customer_id) return;
    const key = String(item.customer_id);
    if (!map[key]) map[key] = { count: 0, total: 0 };
    map[key].count += 1;
    map[key].total += Number(item.total || 0);
  });
  return map;
}, [sales]);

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
setSelectedIds([]);

},[
search,
user?.id,
user?.role,
branchId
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

const selectedRows = useMemo(
  () => getSelectedRows(filtered, selectedIds),
  [filtered, selectedIds]
);
const allVisibleSelected =
  rows.length > 0 &&
  rows.every((item) => selectedIds.includes(String(item.id)));

function toggleRowSelection(id) {
  const key = String(id);
  setSelectedIds((current) =>
    current.includes(key)
      ? current.filter((value) => value !== key)
      : [...current, key]
  );
}

function toggleVisibleRows() {
  const visibleIds = rows.map((item) => String(item.id));
  const allSelected = visibleIds.length > 0 &&
    visibleIds.every((id) => selectedIds.includes(id));
  setSelectedIds((current) => {
    const remaining = current.filter((id) => !visibleIds.includes(id));
    return allSelected ? remaining : [...remaining, ...visibleIds];
  });
}

function exportSelectedRows() {
  const columns = [
    { key: "name", label: "Customer" },
    { key: "phone", label: "Phone" },
    { key: "address", label: "Address" }
  ];
  const filename = `customers-selected-${new Date().toISOString().slice(0, 10)}.csv`;
  if (exportRowsToCsv(filename, selectedRows, columns)) {
    setSelectedIds([]);
  }
}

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

      <PageHeader
        title="Customers"
        description="CRM & sales management"
        actions={canAddCustomer && (
          <button
            onClick={openAdd}
            className="h-11 rounded-2xl bg-indigo-600 hover:bg-indigo-500 flex items-center justify-center gap-2 px-4 font-semibold"
          >
            <Plus size={18} />
            Add Customer
          </button>
        )}
      />

      {isFullAdmin && unlinkedHistory.length > 0 && (
        <div className="rounded-3xl border border-amber-400/20 bg-amber-400/5 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-semibold">Unlinked legacy history</h2>
              <p className="text-sm text-slate-400">
                Records with ambiguous names stay unassigned until an admin confirms the customer. No history is deleted.
              </p>
            </div>
            <button
              type="button"
              onClick={refreshUnlinkedHistory}
              disabled={historyLoading}
              className="h-9 px-3 rounded-xl bg-white/10 text-sm disabled:opacity-50"
            >
              {historyLoading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
          {unlinkedHistory.length === 0 ? (
            <p className="text-sm text-slate-400">
              {historyLoading ? "Loading records..." : "No unlinked customer history found."}
            </p>
          ) : (
            <div className="space-y-2">
              {unlinkedHistory.map((record) => {
                const key = `${record.source}:${record.id}`;
                const candidates = record.candidate_customers || [];
                const selected = historySelections[key] ||
                  (candidates.length === 1 ? String(candidates[0].id) : "");
                return (
                  <div key={key} className="rounded-2xl bg-slate-950/60 border border-white/5 p-3 flex flex-col lg:flex-row lg:items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">
                        {record.customer_name || "Unnamed customer"} — {record.source} #{record.id}
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        {record.reason === "ambiguous" ? "Multiple possible customers" : "No exact customer match"}
                        {record.phone ? ` · Phone: ${record.phone}` : ""}
                        {record.remaining !== undefined ? ` · Remaining: ${money(record.remaining)}` : ""}
                      </div>
                    </div>
                    <select
                      aria-label="Choose customer history record"
                      className="input lg:max-w-xs"
                      value={selected}
                      disabled={candidates.length === 0}
                      onChange={(event) => setHistorySelections((current) => ({
                        ...current,
                        [key]: event.target.value
                      }))}
                    >
                      <option value="">Choose matching customer</option>
                      {candidates.map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>
                          #{candidate.id} · {candidate.name}{candidate.phone ? ` · ${candidate.phone}` : ""}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => linkHistoryRecord(record)}
                      disabled={!selected || historyBusyKey === key || !linkCustomerHistory}
                      className="h-10 px-4 rounded-xl bg-indigo-600 disabled:opacity-40"
                    >
                      {historyBusyKey === key ? "Linking..." : "Link history"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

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
                salesMap[String(x.id)]?.count > 0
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
            aria-label="Search customers..." />
          </div>

          <span
            title={isArabic ? "يمكنك التواصل المباشر من داخل بطاقة كل عميل" : "Contact customers directly from each row action"}
            className="h-11 rounded-2xl bg-white/5 border border-white/10 px-4 inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0"
          >
            <MessageCircle size={16} aria-hidden="true" />
            {isArabic ? "تواصل مباشر من الصفوف" : "Instant Contact"}
          </span>

        </div>

        <SavedSearches
          module="customers"
          userId={user?.id}
          branchId={branchId}
          query={search}
          onApply={(value) => { setSearch(value); setPage(1); }}
          className="mt-3"
        />

      </div>

      {canExportCustomers && (
        <BulkSelectionToolbar
          selectedCount={selectedRows.length}
          visibleCount={rows.length}
          allVisibleSelected={allVisibleSelected}
          onToggleVisible={toggleVisibleRows}
          onExport={exportSelectedRows}
          onClear={() => setSelectedIds([])}
        />
      )}

      <div className="rounded-3xl border border-white/10 bg-white/5 overflow-hidden">

        <div className="overflow-auto">

          <table className="w-full min-w-[1000px]">

            <thead className="bg-white/5 text-left">
              <tr>
                {canExportCustomers && <th className="p-4">{isArabic ? "تحديد" : "Select"}</th>}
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
                    colSpan={canExportCustomers ? "7" : "6"}
                    className="p-8 text-center text-slate-400"
                  >
                    No customers found
                  </td>
                </tr>
              )}

              {rows.map(
                (item) => {
                  const s =
                    salesMap[String(item.id)];

                  const phone =
                    normalizePhone(
                      item.phone
                    );

                  return (
                    <tr
                      key={item.id}
                      className="border-t border-white/5"
                    >
                      {canExportCustomers && (
                        <td className="p-4">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(String(item.id))}
                            onChange={() => toggleRowSelection(item.id)}
                            aria-label={isArabic ? `تحديد العميل ${item.name}` : `Select customer ${item.name}`}
                          />
                        </td>
                      )}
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

      <Modal
        open={open}
        setOpen={setOpen}
        editMode={editMode}
        form={form}
        setForm={setForm}
        loading={loading}
        save={save}
        onClose={resetForm}
      />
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


function Modal({ open, setOpen, editMode, form, setForm, loading, save, onClose }) {
  const close = () => { setOpen(false); onClose?.(); };
  const { dialogRef, titleId } = useAccessibleDialog(open, close);

  if (!open) return null;

  return (
    <div className="app-dialog-backdrop fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">

      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="app-dialog-panel w-full max-w-xl rounded-3xl border border-white/10 bg-slate-900 p-6">

        <div className="flex items-center justify-between mb-5">
          <h2 id={titleId} className="text-xl font-bold">
            {editMode ? "Edit Customer" : "Add Customer"}
          </h2>

          <button
            type="button" aria-label="Close customer dialog" onClick={close}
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
          aria-label="Customer Name" />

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
          aria-label="Phone" />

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
          aria-label="Address" />

          <button
            disabled={loading}
            onClick={save}
            className="h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold"
          >
            {loading ? "Saving..." : "Save Customer"}
          </button>

        </div>

      </section>

    </div>
  );
}
