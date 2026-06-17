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

import {
 num
}
from "../utils/numbers";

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

/* =====================================
   COMPONENT
===================================== */

export default function Installments({
  installments = [],
  addInstallment,
  payInstallment,
  deleteInstallment,
  user
}) {
  const isAdmin =
    [
      "admin",
      "owner",
      "superadmin"
    ].includes(
      user?.role
    );

  const limit = 10;

  const [search, setSearch] =
    useState("");

  const [page, setPage] =
    useState(1);

  const [open, setOpen] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [form, setForm] =
    useState({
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
     CARD
  ===================================== */

  function Card({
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

  /* =====================================
     MODAL
  ===================================== */

  function Modal() {
    if (!open)
      return null;

    return (
      <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
        <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-slate-900 p-6">

          <div className="flex items-center justify-between mb-5">
            <h2 className="text-xl font-bold">
              Add Plan
            </h2>

            <button
              onClick={() =>
                setOpen(
                  false
                )
              }
              className="p-2 rounded-xl bg-white/5"
            >
              <X
                size={18}
              />
            </button>
          </div>

          <div className="grid gap-4">

            <input
              className="input"
              placeholder="Customer Name"
              value={
                form.customer_name
              }
              onChange={(e) =>
                setForm({
                  ...form,
                  customer_name:
                    e.target
                      .value
                })
              }
            />

            <input
              className="input"
              placeholder="Phone"
              value={
                form.phone
              }
              onChange={(e) =>
                setForm({
                  ...form,
                  phone:
                    e.target
                      .value
                })
              }
            />

            <input
              className="input"
              placeholder="Product"
              value={
                form.product_name
              }
              onChange={(e) =>
                setForm({
                  ...form,
                  product_name:
                    e.target
                      .value
                })
              }
            />

            <input
              className="input"
              placeholder="Total Price"
              value={
                form.total
              }
              onChange={(e) =>
                setForm({
                  ...form,
                  total:
                    e.target
                      .value
                })
              }
            />

            <input
              className="input"
              placeholder="Paid"
              value={
                form.paid
              }
              onChange={(e) =>
                setForm({
                  ...form,
                  paid:
                    e.target
                      .value
                })
              }
            />

            <input
              className="input"
              placeholder="Months"
              value={
                form.months
              }
              onChange={(e) =>
                setForm({
                  ...form,
                  months:
                    e.target
                      .value
                })
              }
            />

            <button
              disabled={
                loading
              }
              onClick={
                save
              }
              className="h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold disabled:opacity-70"
            >
              {loading
                ? "Saving..."
                : "Save Plan"}
            </button>

          </div>

        </div>
      </div>
    );
  }

  /* =====================================
     RENDER
  ===================================== */

  return (
    <div className="space-y-6">

      <div>
        <h1 className="text-3xl font-bold">
          Installments
        </h1>

        <p className="text-slate-400 mt-1">
          Finance & customer plans
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <Card
          title="Contracts"
          value={
            stats.totalContracts
          }
          icon={
            <Wallet size={20} />
          }
        />

        <Card
          title="Active"
          value={
            stats.activeCount
          }
          icon={
            <Clock3 size={20} />
          }
        />

        <Card
          title="Paid"
          value={
            stats.paidCount
          }
          icon={
            <CheckCircle2 size={20} />
          }
        />

        <Card
          title="Remaining"
          value={money(
            stats.totalRemaining
          )}
          icon={
            <AlertTriangle size={20} />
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

          {isAdmin && (
            <button
              onClick={() =>
                setOpen(
                  true
                )
              }
              className="h-11 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold flex items-center justify-center gap-2"
            >
              <Plus size={18} />
              Add Plan
            </button>
          )}

        </div>

      </div>

      <div className="rounded-3xl border border-white/10 bg-white/5 overflow-hidden">

        <div className="overflow-auto">

          <table className="w-full min-w-[1200px]">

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

                          {isAdmin && (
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

      <Modal />

    </div>
  );
}