import {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Phone,
  MessageCircle,
  Truck,
  Wallet,
  ShoppingBag,
  X,
  ChevronLeft,
  ChevronRight,
  Building2,
  CheckCircle2
} from "lucide-react";

function num(v) {
  return Number(v) || 0;
}

function money(v) {
  return `${num(v).toLocaleString()} EGP`;
}

function cleanPhone(v) {
  return String(v || "").replace(/\D/g, "");
}

export default function Suppliers({
  suppliers = [],
  purchases = [],
  addSupplier,
  updateSupplier,
  deleteSupplier,
  user
}) {
  const isAdmin =
    [
      "admin",
      "owner",
      "superadmin",
      "manager"
    ].includes(
      user?.role
    );

  const [search, setSearch] =
    useState("");

  const [page, setPage] =
    useState(1);

  const [open, setOpen] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [editMode, setEditMode] =
    useState(false);

  const [currentId, setCurrentId] =
    useState(null);

  const [form, setForm] =
    useState({
      name: "",
      phone: "",
      company: "",
      address: ""
    });

  const limit = 10;

  /* ===============================
     FILTER
  =============================== */

  const filtered =
    useMemo(() => {
      const q =
        search
          .trim()
          .toLowerCase();

      return suppliers.filter(
        (x) =>
          String(
            x.name || ""
          )
            .toLowerCase()
            .includes(q) ||

          String(
            x.phone || ""
          ).includes(search) ||

          String(
            x.company || ""
          )
            .toLowerCase()
            .includes(q) ||

          String(
            x.address || ""
          )
            .toLowerCase()
            .includes(q)
      );
    }, [
      suppliers,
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
    if (page > pages) {
      setPage(pages);
    }
  }, [page, pages]);

  const rows =
    filtered.slice(
      (page - 1) *
        limit,
      page * limit
    );

  /* ===============================
     STATS
  =============================== */

  const totalPurchases =
    purchases.reduce(
      (s, x) =>
        s +
        num(x.total),
      0
    );

  const totalOrders =
    purchases.length;

  const activeSuppliers =
    suppliers.filter(
      (x) =>
        x.name ||
        x.company
    ).length;

  function getStats(name) {
    const rows =
      purchases.filter(
        (x) =>
          x.supplier_name ===
          name
      );

    return {
      count:
        rows.length,

      total:
        rows.reduce(
          (
            s,
            x
          ) =>
            s +
            num(
              x.total
            ),
          0
        )
    };
  }

  /* ===============================
     FORM
  =============================== */

  function resetForm() {
    setForm({
      name: "",
      phone: "",
      company: "",
      address: ""
    });

    setCurrentId(
      null
    );

    setEditMode(
      false
    );
  }

  function openAdd() {
    resetForm();
    setOpen(true);
  }

  function openEdit(item) {
    setEditMode(true);
    setCurrentId(
      item.id
    );

    setForm({
      name:
        item.name || "",
      phone:
        item.phone || "",
      company:
        item.company || "",
      address:
        item.address || ""
    });

    setOpen(true);
  }

  async function save() {
    if (
      !form.name.trim()
    ) {
      alert(
        "Supplier name required"
      );
      return;
    }

    try {
      setLoading(true);

      if (
        editMode
      ) {
        await updateSupplier?.(
          currentId,
          form
        );
      } else {
        await addSupplier?.(
          form
        );
      }

      setOpen(false);
      resetForm();

    } finally {
      setLoading(false);
    }
  }

  async function remove(id) {
    const ok =
      window.confirm(
        "Delete supplier?"
      );

    if (!ok)
      return;

    await deleteSupplier?.(
      id
    );
  }

  /* ===============================
     CARD
  =============================== */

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

          <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 grid place-items-center">
            {icon}
          </div>

        </div>
      </div>
    );
  }

  /* ===============================
     MODAL
  =============================== */

  function Modal() {
    if (!open)
      return null;

    return (
      <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">

        <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-slate-900 p-6">

          <div className="flex items-center justify-between mb-5">

            <h2 className="text-xl font-bold">
              {editMode
                ? "Edit Supplier"
                : "Add Supplier"}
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
              placeholder="Supplier Name"
              value={form.name}
              onChange={(e) =>
                setForm({
                  ...form,
                  name:
                    e.target.value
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
                  phone:
                    e.target.value
                })
              }
            />

            <input
              className="input"
              placeholder="Company"
              value={form.company}
              onChange={(e) =>
                setForm({
                  ...form,
                  company:
                    e.target.value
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
                  address:
                    e.target.value
                })
              }
            />

            <button
              disabled={loading}
              onClick={save}
              className="h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold"
            >
              {loading
                ? "Saving..."
                : "Save Supplier"}
            </button>

          </div>

        </div>

      </div>
    );
  }

  return (
    <div className="space-y-6">

      <div>
        <h1 className="text-3xl font-bold">
          Suppliers
        </h1>

        <p className="text-slate-400 mt-1">
          Vendor management system
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <Card
          title="Suppliers"
          value={suppliers.length}
          icon={<Truck size={20} />}
        />

        <Card
          title="Orders"
          value={totalOrders}
          icon={<ShoppingBag size={20} />}
        />

        <Card
          title="Purchased"
          value={money(totalPurchases)}
          icon={<Wallet size={20} />}
        />

        <Card
          title="Active"
          value={activeSuppliers}
          icon={<Building2 size={20} />}
        />

      </div>

      <div className="rounded-3xl border border-white/10 bg-white/5 p-4 grid md:grid-cols-2 gap-3">

        <div className="relative">
          <Search
            size={18}
            className="absolute left-3 top-3.5 text-slate-400"
          />

          <input
            placeholder="Search supplier..."
            value={search}
            onChange={(e) =>
              setSearch(
                e.target.value
              )
            }
            className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 pl-10 pr-4"
          />
        </div>

        {isAdmin && (
          <button
            onClick={openAdd}
            className="h-11 rounded-2xl bg-indigo-600 hover:bg-indigo-500 flex items-center justify-center gap-2"
          >
            <Plus size={18} />
            Add Supplier
          </button>
        )}

      </div>

      <div className="rounded-3xl border border-white/10 bg-white/5 overflow-auto">

        <table className="w-full min-w-[1100px]">

          <thead className="bg-white/5 text-left">
            <tr>
              <th className="p-4">Name</th>
              <th className="p-4">Phone</th>
              <th className="p-4">Company</th>
              <th className="p-4">Orders</th>
              <th className="p-4">Total</th>
              <th className="p-4">Actions</th>
            </tr>
          </thead>

          <tbody>

            {rows.map(
              (item) => {
                const s =
                  getStats(
                    item.name
                  );

                const phone =
                  cleanPhone(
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
                      {item.company || "-"}
                    </td>

                    <td className="p-4">
                      {s.count}
                    </td>

                    <td className="p-4 font-semibold">
                      {money(s.total)}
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
                              href={`https://wa.me/2${phone}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-2 rounded-xl bg-emerald-600/20"
                            >
                              <MessageCircle size={16} />
                            </a>
                          </>
                        )}

                        {isAdmin && (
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

            {!rows.length && (
              <tr>
                <td
                  colSpan="6"
                  className="p-8 text-center text-slate-400"
                >
                  No suppliers found
                </td>
              </tr>
            )}

          </tbody>

        </table>

      </div>

      <div className="flex items-center justify-center gap-3">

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
          disabled={page === pages}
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