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
  Wallet,
  Clock3,
  CheckCircle2,
  AlertTriangle,
  MessageCircle,
  X,
  ChevronLeft,
  ChevronRight
} from "lucide-react";

import api from "../api";
import { num } from "../utils/numbers";
import { money } from "../utils/money";
import { normalizePhone } from "../utils/phone";
import { isAdmin } from "../utils/permissions"; // Centralized isAdmin check
import StatCard from "./ui/StatCard"; // Centralized StatCard
import PageHeader from "./ui/PageHeader";

/* =====================================
   HELPERS
===================================== */

/* =====================================
   COMPONENT
===================================== */

export default function Installments({
  installments = [],
  customers = [],
  addInstallment,
  payInstallment,
  deleteInstallment,
  user,
  initialSearch = "",
  branchId = null
}) {
  const adminAccess =
    isAdmin(
      user?.role
    );

  const limit = 10;

  const [search, setSearch] =
    useState(initialSearch);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  const [page, setPage] =
    useState(1);

  const [open, setOpen] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [collectionSummary, setCollectionSummary] = useState(null);
  const [historyContract, setHistoryContract] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setCollectionSummary(null);
    if (!branchId) return () => controller.abort();
    api.get("/installments/collections/summary", { signal: controller.signal })
      .then((response) => setCollectionSummary(response?.data?.summary || null))
      .catch(() => setCollectionSummary(null));
    return () => controller.abort();
  }, [branchId, user?.id, user?.role]);

  const [form, setForm] =
    useState({
      customer_id: "",
      customer_name: "",
      phone: "",
      product_name: "",
      total: "",
      paid: "",
      months: "",
      first_due_date: ""
    });

  /* =====================================
     FILTER
  ===================================== */

  const filtered =
    useMemo(() => {
      const q =
        search
          .trim()
          .toLowerCase();

      return installments.filter(
        (x) =>
          String(
            x.customer_name || ""
          )
            .toLowerCase()
            .includes(q) ||

          String(
            x.phone || ""
          ).includes(search) ||

          String(
            x.product_name || ""
          )
            .toLowerCase()
            .includes(q)
      );
    }, [
      installments,
      search
    ]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const pages =
    Math.max(
      1,
      Math.ceil(
        filtered.length /
          limit
      )
    );

  useEffect(() => {
    if (
      page > pages
    ) {
      setPage(pages);
    }
  }, [
    page,
    pages
  ]);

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

),

[
filtered,
page
]

);

  /* =====================================
     STATS
  ===================================== */

  const stats=
useMemo(()=>({

totalContracts:
installments.length,

totalRemaining:
installments.reduce(
(s,x)=>
s+
num(
x.remaining
),
0
),

activeCount:
installments.filter(
x=>
num(
x.remaining
)>0
).length,

paidCount:
installments.filter(
x=>
num(
x.remaining
)<=0
).length

}),[
installments
]);

  /* =====================================
     HELPERS
  ===================================== */

  function progress(x){

const total=
num(
x.total_price ||
x.total
);

const paid=
Math.min(

total,

num(
x.paid
)

);

if(!total)
return 0;

return Math.round(
(
paid/
total
)
*
100
);

}

  function monthly(x){

const total=
num(
x.total_price ||
x.total
);

const paid=
num(
x.paid
);

const months=
Math.max(
1,
num(
x.months
)
);

const remaining=
Math.max(
0,
total-paid
);

return money(

Math.round(
remaining/
months
)

);

}

  function late(x) {
    return (
      num(
        x.remaining
      ) > 0 &&
      progress(x) <
        50
    );
  }

  function resetForm() {
    setForm({
      customer_id: "",
      customer_name: "",
      phone: "",
      product_name: "",
      total: "",
      paid: "",
      months: "",
      first_due_date: ""
    });
  }

  async function save() {
    if (
      !form.customer_name.trim()
    ) {
      alert(
        "Customer required"
      );
      return;
    }

    if (
      !num(
        form.total
      )
    ) {
      alert(
        "Total required"
      );
      return;
    }

    if (
      !num(
        form.months
      )
    ) {
      alert(
        "Months required"
      );
      return;
    }

    try {
      setLoading(true);

      await addInstallment?.(
        form
      );

      setOpen(false);
      resetForm();

    } finally {
      setLoading(false);
    }
  }

  async function showPaymentHistory(item) {
    setHistoryContract(item);
    setHistoryRows([]);
    setHistoryLoading(true);
    try {
      const response = await api.get("/installments/" + encodeURIComponent(item.id) + "/payments");
      setHistoryRows(Array.isArray(response?.data?.data) ? response.data.data : []);
    } catch (error) {
      alert(error?.response?.data?.message || "Unable to load payment history");
    } finally {
      setHistoryLoading(false);
    }
  }

  async function configureSchedule(item) {
    const firstDueDate = window.prompt("First due date (YYYY-MM-DD). Leave blank to start one month from today:", "");
    if (firstDueDate === null) return;
    try {
      await api.post("/installments/" + encodeURIComponent(item.id) + "/schedule", {
        ...(firstDueDate.trim() ? { firstDueDate: firstDueDate.trim() } : {})
      });
      alert("Installment schedule configured");
    } catch (error) {
      alert(error?.response?.data?.message || "Unable to configure schedule");
    }
  }

  async function remove(id) {
    const ok =
      window.confirm(
        "Delete installment?"
      );

    if (!ok)
      return;

    await deleteInstallment?.(
      id
    );
  }

  /* =====================================
     RENDER
  ===================================== */

  return (
    <div className="app-page">

      <PageHeader
        title="Installments"
        description="Finance & customer plans"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <StatCard // Using centralized StatCard
          title="Contracts"
          value={
            stats.totalContracts
          }
          icon={
            <Wallet size={20} />
          }
        />

        <StatCard // Using centralized StatCard
          title="Active"
          value={
            stats.activeCount
          }
          icon={
            <Clock3 size={20} />
          }
        />

        <StatCard // Using centralized StatCard
          title="Paid"
          value={
            stats.paidCount
          }
          icon={
            <CheckCircle2 size={20} />
          }
        />

        <StatCard // Using centralized StatCard
          title="Remaining"
          value={money(
            stats.totalRemaining
          )}
          icon={
            <AlertTriangle size={20} />
          }
        />

      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard title="Due now" value={collectionSummary ? money(collectionSummary.due) : "—"} icon={<Clock3 size={20} />} />
        <StatCard title="Overdue" value={collectionSummary ? money(collectionSummary.overdue) : "—"} icon={<AlertTriangle size={20} />} />
        <StatCard title="Collected this month" value={collectionSummary ? money(collectionSummary.collectedThisMonth) : "—"} icon={<Wallet size={20} />} />
        <StatCard title="Needs schedule" value={collectionSummary ? money(collectionSummary.unscheduledRemaining) : "—"} icon={<AlertTriangle size={20} />} />
      </div>

      {Number(collectionSummary?.scheduleReconciliationIssues || 0) > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200" role="alert">
          {collectionSummary.scheduleReconciliationIssues} contract schedule(s) do not reconcile with their current remaining balance. Review these records before relying on their due totals. Variance: {money(collectionSummary.scheduleBalanceVariance || 0)}.
        </div>
      )}

      <div className="app-toolbar p-4">

        <div className="grid md:grid-cols-2 gap-3">

          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-3.5 text-slate-400"
            />

            <input
              placeholder="Search installment..."
              value={
                search
              }
              onChange={(e) =>
                setSearch(
                  e.target
                    .value
                )
              }
              className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 pl-10 pr-4 outline-none"
            />
          </div>

          {adminAccess && (
            <button
              onClick={() => {
                resetForm();
                setOpen(true);
              }}
              className="h-11 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold flex items-center justify-center gap-2"
            >
              <Plus size={18} />
              Add Plan
            </button>
          )}

        </div>

      </div>

      <div className="app-table-surface">

        <div className="overflow-auto">

          <table className="app-data-table min-w-[1200px]">

            <thead className="bg-white/5 text-left">
              <tr>
                <th className="p-4">Customer</th>
                <th className="p-4">Product</th>
                <th className="p-4">Paid</th>
                <th className="p-4">Remaining</th>
                <th className="p-4">Due / Schedule</th>
                <th className="p-4">Monthly</th>
                <th className="p-4">Progress</th>
                <th className="p-4">Actions</th>
              </tr>
            </thead>

            <tbody>

              {rows.map(
                (item) => {
                  const p =
                    progress(
                      item
                    );

                  return (
                    <tr
                      key={
                        item.id
                      }
                      className={`border-t border-white/5 ${
                        late(
                          item
                        )
                          ? "bg-red-500/5"
                          : ""
                      }`}
                    >
                      <td className="p-4 font-medium">
                        {
                          item.customer_name
                        }
                      </td>

                      <td className="p-4 text-slate-300">
                        {
                          item.product_name
                        }
                      </td>

                      <td className="p-4">
                        {money(
                          item.paid
                        )}
                      </td>

                      <td className="p-4 font-semibold">
                        {money(item.remaining)}
                      </td>

                      <td className="p-4 text-sm">
                        {item.schedule_configured ? (
                          <div>
                            <div className={num(item.overdue_amount) > 0 ? "text-red-400 font-semibold" : "text-slate-200"}>
                              {money(item.overdue_amount || 0)} overdue
                            </div>
                            <div className="text-xs text-slate-300">Due now: {money(item.due_amount || 0)}</div>
                            <div className="text-xs text-slate-400">Next: {item.next_due_date || "—"}</div>
                          </div>
                        ) : (
                          <span className="text-amber-400">Schedule not configured</span>
                        )}
                      </td>

                      <td className="p-4">
                        {monthly(
                          item
                        )}
                      </td>

                      <td className="p-4">
                        <div className="min-w-[130px]">

                          <div className="h-2 rounded-full bg-white/10 overflow-hidden">

                            <div
                              className={`h-full ${
                                p ===
                                100
                                  ? "bg-emerald-500"
                                  : "bg-indigo-500"
                              }`}
                              style={{
                                width:
                                  p +
                                  "%"
                              }}
                            />

                          </div>

                          <p className="text-xs text-slate-400 mt-1">
                            {p}%
                          </p>

                        </div>
                      </td>

                      <td className="p-4">
                        <div className="flex gap-2 flex-wrap">

                          <button
                            onClick={() =>
                              payInstallment?.(
                                item.id
                              )
                            }
                            className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500"
                          >
                            <CheckCircle2 size={16} />
                          </button>

                          <button type="button" title="Payment history" onClick={() => showPaymentHistory(item)} className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs">History</button>
                          {!item.schedule_configured && adminAccess && (
                            <button type="button" title="Configure due dates" onClick={() => configureSchedule(item)} className="p-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-xs">Schedule</button>
                          )}

                          {item.phone && (
                            <a
                              href={`https://wa.me/${normalizePhone(item.phone)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30"
                            >
                              <MessageCircle size={16} />
                            </a>
                          )}

                          <button
                            onClick={() =>
                              window.print()
                            }
                            className="p-2 rounded-xl bg-sky-600/20 hover:bg-sky-600/30"
                          >
                            <Printer size={16} />
                          </button>

                          {adminAccess && (
                            <button
                              onClick={() =>
                                remove(
                                  item.id
                                )
                              }
                              className="p-2 rounded-xl bg-red-500/20 hover:bg-red-500/30"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}

                        </div>
                      </td>

                    </tr>
                  );
                }
              )}

              {!rows.length && (
                <tr>
                  <td
                    colSpan="8"
                    className="p-8 text-center text-slate-400"
                  >
                    No plans found
                  </td>
                </tr>
              )}

            </tbody>

          </table>

        </div>

      </div>

      <div className="flex items-center justify-center gap-3">

        <button
          onClick={() =>
            setPage(
              Math.max(
                1,
                page - 1
              )
            )
          }
          disabled={
            page === 1
          }
          className="p-2 rounded-xl bg-white/5 disabled:opacity-40"
        >
          <ChevronLeft size={18} />
        </button>

        <div className="px-4 py-2 rounded-xl bg-white/5">
          {page} / {pages}
        </div>

        <button
          onClick={() =>
            setPage(
              Math.min(
                pages,
                page + 1
              )
            )
          }
          disabled={
            page === pages
          }
          className="p-2 rounded-xl bg-white/5 disabled:opacity-40"
        >
          <ChevronRight size={18} />
        </button>

      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold">Add Plan</h2>
              <button onClick={() => { setOpen(false); resetForm(); }} className="p-2 rounded-xl bg-white/5" aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="grid gap-4">
              <select
                className="input"
                value={form.customer_id}
                onChange={(e) => {
                  const selected = customers.find((customer) => String(customer.id) === e.target.value);
                  setForm({
                    ...form,
                    customer_id: e.target.value,
                    customer_name: selected?.name || form.customer_name,
                    phone: selected?.phone || ""
                  });
                }}
              >
                <option value="">Select existing customer (optional)</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}{customer.phone ? ` — ${customer.phone}` : ""}
                  </option>
                ))}
              </select>
              <input className="input" placeholder="Customer Name" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_id: "", customer_name: e.target.value })} />
              <input className="input" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, customer_id: "", phone: e.target.value })} />
              <input className="input" placeholder="Product" value={form.product_name} onChange={(e) => setForm({ ...form, product_name: e.target.value })} />
              <input className="input" inputMode="decimal" type="number" min="0" placeholder="Total Price" value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value })} />
              <input className="input" inputMode="decimal" type="number" min="0" placeholder="Paid" value={form.paid} onChange={(e) => setForm({ ...form, paid: e.target.value })} />
              <input className="input" inputMode="numeric" type="number" min="1" step="1" placeholder="Months" value={form.months} onChange={(e) => setForm({ ...form, months: e.target.value })} />
              <label className="grid gap-1 text-sm text-slate-300">First payment due date (optional)<input className="input" type="date" value={form.first_due_date} onChange={(e) => setForm({ ...form, first_due_date: e.target.value })} /></label>
              <button disabled={loading} onClick={save} className="h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold disabled:opacity-70">
                {loading ? "Saving..." : "Save Plan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {historyContract && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[80vh] overflow-auto rounded-3xl border border-white/10 bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl font-bold">Payment history</h2>
                <p className="text-sm text-slate-400">{historyContract.customer_name} · {historyContract.product_name}</p>
              </div>
              <button type="button" onClick={() => setHistoryContract(null)} className="p-2 rounded-xl bg-white/5" aria-label="Close"><X size={18} /></button>
            </div>
            {historyLoading ? <p className="text-slate-400">Loading receipts…</p> : historyRows.length ? (
              <div className="space-y-2">
                {historyRows.map((payment) => (
                  <div key={payment.id} className="flex items-center justify-between gap-4 rounded-xl bg-white/5 p-3">
                    <div>
                      <p className="font-medium">{payment.paymentType === "legacy_opening_balance" ? "Legacy opening balance" : payment.paymentType === "initial_payment" ? "Initial payment" : "Payment"}</p>
                      <p className="text-xs text-slate-400">{payment.paymentDate || "Original payment date unavailable"}{payment.note ? " · " + payment.note : ""}</p>
                    </div>
                    <strong>{money(payment.amount)}</strong>
                  </div>
                ))}
              </div>
            ) : <p className="text-slate-400">No receipts recorded.</p>}
          </div>
        </div>
      )}

    </div>
  );
}
