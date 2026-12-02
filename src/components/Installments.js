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
  ChevronRight,
  History
} from "lucide-react";

import { num } from "../utils/numbers";
import { money } from "../utils/money";
import { normalizePhone } from "../utils/phone";
import { isAdmin } from "../utils/permissions"; // Centralized isAdmin check
import StatCard from "./ui/StatCard"; // Centralized StatCard
import PageHeader from "./ui/PageHeader";
import useAccessibleDialog from "../hooks/useAccessibleDialog";
import { getInstallmentPaymentHistory } from "../services/installmentService";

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
  initialSearch = ""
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
  const closePlan = () => { setOpen(false); resetForm(); };
  const { dialogRef, titleId } = useAccessibleDialog(open, closePlan);

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentLoading, setPaymentLoading] = useState(false);
  const closePayment = () => {
    setPaymentOpen(false);
    setPaymentTarget(null);
    setPaymentAmount("");
  };
  const {
    dialogRef: paymentDialogRef,
    titleId: paymentTitleId
  } = useAccessibleDialog(paymentOpen, closePayment);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTarget, setHistoryTarget] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const closeHistory = () => {
    setHistoryOpen(false);
    setHistoryTarget(null);
    setHistoryData(null);
    setHistoryPage(1);
    setHistoryError("");
  };
  const {
    dialogRef: historyDialogRef,
    titleId: historyTitleId
  } = useAccessibleDialog(historyOpen, closeHistory);
  const isArabic = typeof document !== "undefined" &&
    document.documentElement.dir === "rtl";

  const [loading, setLoading] =
    useState(false);

  const [form, setForm] =
    useState({
      customer_id: "",
      customer_name: "",
      phone: "",
      product_name: "",
      total: "",
      paid: "",
      months: ""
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
      months: ""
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

  function openPayment(item) {
    setPaymentTarget(item);
    setPaymentAmount("");
    setPaymentOpen(true);
  }

  async function submitPayment() {
    if (!paymentTarget || paymentLoading) return;

    const amount = paymentAmount.trim() === ""
      ? undefined
      : Number(paymentAmount);
    if (amount !== undefined && (!Number.isFinite(amount) || amount <= 0)) {
      alert(isArabic ? "أدخل مبلغًا صحيحًا أكبر من صفر" : "Enter a valid amount greater than zero");
      return;
    }
    if (amount !== undefined && amount > num(paymentTarget.remaining)) {
      alert(isArabic ? "المبلغ أكبر من المتبقي" : "Payment cannot exceed the remaining balance");
      return;
    }

    setPaymentLoading(true);
    try {
      const result = await payInstallment?.(paymentTarget.id, amount);
      if (result?.success) closePayment();
    } finally {
      setPaymentLoading(false);
    }
  }

  async function loadPaymentHistory(item, requestedPage = 1) {
    setHistoryTarget(item);
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const result = await getInstallmentPaymentHistory(item.id, {
        page: requestedPage,
        limit: 10
      });
      setHistoryData(result);
      setHistoryPage(requestedPage);
    } catch (error) {
      setHistoryError(error.message || (isArabic ? "تعذر تحميل سجل الدفعات" : "Could not load payment history"));
    } finally {
      setHistoryLoading(false);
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
            aria-label="Search installment..." />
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
                        {money(
                          item.remaining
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

                          {num(item.remaining) > 0 && (
                            <button
                              type="button"
                              onClick={() => openPayment(item)}
                              className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500"
                              title={isArabic ? "تسجيل دفعة" : "Record payment"}
                              aria-label={isArabic ? "تسجيل دفعة لهذا العقد" : "Record payment for this contract"}
                            >
                              <CheckCircle2 size={16} />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => loadPaymentHistory(item, 1)}
                            className="p-2 rounded-xl bg-white/10 hover:bg-white/15"
                            title={isArabic ? "سجل الدفعات" : "Payment history"}
                            aria-label={isArabic ? "عرض سجل الدفعات" : "View payment history"}
                          >
                            <History size={16} />
                          </button>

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
                    colSpan="7"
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

      {paymentOpen && paymentTarget && (
        <div className="app-dialog-backdrop fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <section
            ref={paymentDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={paymentTitleId}
            tabIndex={-1}
            className="app-dialog-panel w-full max-w-md rounded-3xl border border-white/10 bg-slate-900 p-6"
          >
            <div className="flex items-center justify-between mb-5">
              <h2 id={paymentTitleId} className="text-xl font-bold">
                {isArabic ? "تسجيل دفعة" : "Record payment"}
              </h2>
              <button type="button" onClick={closePayment} className="p-2 rounded-xl bg-white/5" aria-label={isArabic ? "إغلاق" : "Close"}>
                <X size={18} />
              </button>
            </div>
            <p className="text-sm text-slate-300 mb-2">
              {paymentTarget.customer_name} — {paymentTarget.product_name}
            </p>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="rounded-xl bg-white/5 p-3">
                <p className="text-xs text-slate-400">{isArabic ? "المتبقي" : "Remaining"}</p>
                <p className="font-semibold">{money(paymentTarget.remaining)}</p>
              </div>
              <div className="rounded-xl bg-white/5 p-3">
                <p className="text-xs text-slate-400">{isArabic ? "القسط المقترح" : "Suggested installment"}</p>
                <p className="font-semibold">
                  {money(Math.round((num(paymentTarget.remaining) * 100) / Math.max(1, num(paymentTarget.months))) / 100)}
                </p>
              </div>
            </div>
            <label className="block text-sm mb-2" htmlFor="installment-payment-amount">
              {isArabic ? "المبلغ المدفوع" : "Payment amount"}
            </label>
            <input
              id="installment-payment-amount"
              className="input"
              type="number"
              inputMode="decimal"
              min="0.01"
              max={paymentTarget.remaining}
              step="0.01"
              value={paymentAmount}
              onChange={(event) => setPaymentAmount(event.target.value)}
              placeholder={isArabic ? "اتركه فارغًا لاستخدام القسط المقترح" : "Leave blank to use the suggested installment"}
              autoFocus
            />
            <p className="text-xs text-slate-400 mt-2 mb-5">
              {isArabic
                ? "عند ترك المبلغ فارغًا سيحسب النظام الدفعة تلقائيًا من المتبقي وعدد الأشهر."
                : "Leave the amount blank to let the server calculate the next split from the remaining balance and months."}
            </p>
            <div className="flex gap-3">
              <button type="button" onClick={closePayment} className="flex-1 h-11 rounded-xl bg-white/10">
                {isArabic ? "إلغاء" : "Cancel"}
              </button>
              <button type="button" disabled={paymentLoading} onClick={submitPayment} className="flex-1 h-11 rounded-xl bg-indigo-600 disabled:opacity-60">
                {paymentLoading ? (isArabic ? "جارٍ الحفظ..." : "Saving...") : (isArabic ? "تأكيد الدفعة" : "Confirm payment")}
              </button>
            </div>
          </section>
        </div>
      )}

      {historyOpen && historyTarget && (
        <div className="app-dialog-backdrop fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <section
            ref={historyDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={historyTitleId}
            tabIndex={-1}
            className="app-dialog-panel w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-3xl border border-white/10 bg-slate-900 p-6"
          >
            <div className="flex items-center justify-between gap-3 mb-5">
              <div>
                <h2 id={historyTitleId} className="text-xl font-bold">
                  {isArabic ? "سجل الدفعات" : "Payment history"}
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  {historyTarget.customer_name} — {historyTarget.product_name}
                </p>
              </div>
              <button type="button" onClick={closeHistory} className="p-2 rounded-xl bg-white/5" aria-label={isArabic ? "إغلاق" : "Close"}>
                <X size={18} />
              </button>
            </div>

            {historyLoading ? (
              <div className="py-10 text-center text-slate-400">{isArabic ? "جارٍ تحميل السجل..." : "Loading history..."}</div>
            ) : historyError ? (
              <div role="alert" className="py-6 text-center text-red-300">{historyError}</div>
            ) : (
              <>
                {historyData?.summary && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                    <div className="rounded-xl bg-white/5 p-3">
                      <p className="text-xs text-slate-400">{isArabic ? "إجمالي المدفوع" : "Total paid"}</p>
                      <p className="font-semibold">{money(historyData.summary.currentPaid)}</p>
                    </div>
                    <div className="rounded-xl bg-white/5 p-3">
                      <p className="text-xs text-slate-400">{isArabic ? "الموثق في السجل" : "Recorded in ledger"}</p>
                      <p className="font-semibold">{money(historyData.summary.recordedPaid)}</p>
                    </div>
                    <div className="rounded-xl bg-white/5 p-3">
                      <p className="text-xs text-slate-400">{isArabic ? "مدفوعات قديمة غير موثقة" : "Earlier unrecorded payments"}</p>
                      <p className="font-semibold">{money(historyData.summary.unrecordedPaid)}</p>
                    </div>
                  </div>
                )}

                {Number(historyData?.summary?.unrecordedPaid || 0) > 0 && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200 mb-4">
                    {isArabic
                      ? "هذا المبلغ موجود في رصيد العقد قبل تفعيل سجل الدفعات. لم ننشئ له دفعات أو تواريخ بأثر رجعي."
                      : "This amount was already present on the contract before payment history was introduced. No historical payments or dates have been fabricated."}
                  </div>
                )}

                {historyData?.summary?.historyMismatch && (
                  <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200 mb-4">
                    {isArabic
                      ? "إجمالي سجل الدفعات أكبر من رصيد المدفوع الحالي. يلزم مراجعة حساب العقد."
                      : "The recorded payment total exceeds the current paid balance. This contract needs reconciliation."}
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="app-data-table min-w-[650px]">
                    <thead>
                      <tr>
                        <th className="p-3">{isArabic ? "التاريخ" : "Date"}</th>
                        <th className="p-3">{isArabic ? "النوع" : "Type"}</th>
                        <th className="p-3">{isArabic ? "المبلغ" : "Amount"}</th>
                        <th className="p-3">{isArabic ? "المدفوع بعد الحركة" : "Paid after"}</th>
                        <th className="p-3">{isArabic ? "المتبقي" : "Remaining"}</th>
                        <th className="p-3">{isArabic ? "بواسطة" : "Recorded by"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(historyData?.data || []).map((entry) => (
                        <tr key={entry.id} className="border-t border-white/5">
                          <td className="p-3 text-sm">{entry.created_at}</td>
                          <td className="p-3 text-sm">
                            {entry.entry_type === "opening"
                              ? (isArabic ? "دفعة عند إنشاء العقد" : "Opening payment")
                              : (isArabic ? "دفعة" : "Payment")}
                          </td>
                          <td className="p-3 font-semibold">{money(entry.amount)}</td>
                          <td className="p-3">{money(entry.paid_after)}</td>
                          <td className="p-3">{money(entry.remaining_after)}</td>
                          <td className="p-3 text-sm">{entry.created_by_username || "—"}</td>
                        </tr>
                      ))}
                      {!historyData?.data?.length && (
                        <tr>
                          <td colSpan="6" className="p-8 text-center text-slate-400">
                            {isArabic ? "لا توجد دفعات مسجلة بعد." : "No recorded payments yet."}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center justify-center gap-3 mt-4">
                  <button
                    type="button"
                    disabled={historyPage <= 1 || historyLoading}
                    onClick={() => loadPaymentHistory(historyTarget, historyPage - 1)}
                    className="p-2 rounded-xl bg-white/5 disabled:opacity-40"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <span className="text-sm text-slate-400">
                    {historyPage} / {Math.max(1, Math.ceil(Number(historyData?.pagination?.total || 0) / 10))}
                  </span>
                  <button
                    type="button"
                    disabled={historyPage >= Math.max(1, Math.ceil(Number(historyData?.pagination?.total || 0) / 10)) || historyLoading}
                    onClick={() => loadPaymentHistory(historyTarget, historyPage + 1)}
                    className="p-2 rounded-xl bg-white/5 disabled:opacity-40"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {open && (
        <div className="app-dialog-backdrop fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="app-dialog-panel w-full max-w-xl rounded-3xl border border-white/10 bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 id={titleId} className="text-xl font-bold">Add Plan</h2>
              <button type="button" onClick={closePlan} className="p-2 rounded-xl bg-white/5" aria-label="Close installment dialog">
                <X size={18} />
              </button>
            </div>
            <div className="grid gap-4">
              <select
                aria-label="Existing customer (optional)"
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
              <input className="input" placeholder="Customer Name" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_id: "", customer_name: e.target.value })} aria-label="Customer Name" />
              <input className="input" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, customer_id: "", phone: e.target.value })} aria-label="Phone" />
              <input className="input" placeholder="Product" value={form.product_name} onChange={(e) => setForm({ ...form, product_name: e.target.value })} aria-label="Product" />
              <input className="input" inputMode="decimal" type="number" min="0" placeholder="Total Price" value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value })} aria-label="Total Price" />
              <input className="input" inputMode="decimal" type="number" min="0" placeholder="Paid" value={form.paid} onChange={(e) => setForm({ ...form, paid: e.target.value })} aria-label="Paid" />
              <input className="input" inputMode="numeric" type="number" min="1" step="1" placeholder="Months" value={form.months} onChange={(e) => setForm({ ...form, months: e.target.value })} aria-label="Months" />
              <button disabled={loading} onClick={save} className="h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold disabled:opacity-70">
                {loading ? "Saving..." : "Save Plan"}
              </button>
            </div>
          </section>
        </div>
      )}

    </div>
  );
}
