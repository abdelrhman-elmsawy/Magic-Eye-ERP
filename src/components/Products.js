import {
  useEffect,
  useMemo,
  useState,
  memo
} from "react";

import {
  Plus,
  Pencil,
  Trash2,
  ShoppingCart,
  PackagePlus,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Boxes,
  DollarSign
} from "lucide-react";

/* =====================================
   HELPERS
===================================== */

const EMPTY_FORM = {
  name: "",
  barcode: "",
  cost_price: "",
  price: "",
  quantity: "",
  min_quantity: "3"
};

const money = (n) =>
  Number(n || 0).toLocaleString() +
  " EGP";

/* =====================================
   CARD
===================================== */

const Card = memo(function Card({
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
});

/* =====================================
   MAIN
===================================== */

export default function Products({
  user,
  products = [],
  search = "",
  setSearch,
  sellProduct,
  addProduct,
  updateProduct,
  deleteProduct,
  addStock
}) {
  const isAdmin =
    [
      "admin",
      "owner",
      "superadmin"
    ].includes(
      user?.role
    );

  const [page, setPage] =
    useState(1);

  const [quickQty, setQuickQty] =
    useState({});

  const limit = 10;

  const filtered =
    useMemo(() => {
      const q =
        String(search || "")
          .trim()
          .toLowerCase();

      if (!q)
        return products;

      return products.filter(
        (item) =>
          String(
            item.name || ""
          )
            .toLowerCase()
            .includes(q) ||
          String(
            item.barcode || ""
          ).includes(search)
      );
    }, [
      products,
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

  const rows =
    filtered.slice(
      (page - 1) *
        limit,
      page * limit
    );

  const stats =
    useMemo(() => {
      return {
        totalStock:
          filtered.reduce(
            (
              s,
              x
            ) =>
              s +
              Number(
                x.quantity ||
                  0
              ),
            0
          ),

        lowStock:
          filtered.filter(
            (x) =>
              Number(
                x.quantity ||
                  0
              ) <=
              Number(
                x.min_quantity ||
                  3
              )
          ).length,

        stockValue:
          filtered.reduce(
            (
              s,
              x
            ) =>
              s +
              Number(
                x.quantity ||
                  0
              ) *
                Number(
                  x.cost_price ||
                    0
                ),
            0
          )
      };
    }, [filtered]);

  async function quickSell(id) {
    const qty =
      Number(
        quickQty[id] ||
          1
      );

    if (qty <= 0)
      return;

    await sellProduct?.(
      id,
      qty
    );

    setQuickQty(
      (p) => ({
        ...p,
        [id]: 1
      })
    );
  }

  async function remove(id) {
    const ok =
      window.confirm(
        "Delete product?"
      );

    if (!ok)
      return;

    await deleteProduct?.(
      id
    );
  }

  return (
    <div className="space-y-6">

      {/* CARDS */}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <Card
          title="Products"
          value={
            filtered.length
          }
          icon={
            <Boxes size={20} />
          }
        />

        <Card
          title="Units Stock"
          value={
            stats.totalStock
          }
          icon={
            <PackagePlus size={20} />
          }
        />

        <Card
          title="Low Stock"
          value={
            stats.lowStock
          }
          icon={
            <AlertTriangle size={20} />
          }
        />

        <Card
          title="Stock Value"
          value={money(
            stats.stockValue
          )}
          icon={
            <DollarSign size={20} />
          }
        />

      </div>

      {/* SEARCH */}

      <div className="rounded-3xl border border-white/10 bg-white/5 p-4 flex gap-3">

        <input
          value={search}
          onChange={(e) =>
            setSearch(
              e.target.value
            )
          }
          placeholder="Search products..."
          className="flex-1 h-11 rounded-2xl bg-slate-900 border border-white/10 px-4"
        />

      </div>

      {/* TABLE */}

      <div className="rounded-3xl border border-white/10 bg-white/5 overflow-hidden">

        <div className="overflow-auto">

          <table className="w-full min-w-[1200px]">

            <thead className="bg-white/5 text-left">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">Barcode</th>
                <th className="p-4">Cost</th>
                <th className="p-4">Price</th>
                <th className="p-4">Qty</th>
                <th className="p-4">Sell</th>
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
                    <td className="p-4 font-medium">
                      {item.name}
                    </td>

                    <td className="p-4">
                      {item.barcode || "-"}
                    </td>

                    <td className="p-4">
                      {money(
                        item.cost_price
                      )}
                    </td>

                    <td className="p-4">
                      {money(
                        item.price
                      )}
                    </td>

                    <td className="p-4">
                      <span className={`px-3 py-1 rounded-xl ${
                        Number(item.quantity) <= Number(item.min_quantity || 3)
                          ? "bg-red-500/15 text-red-300"
                          : "bg-emerald-500/15 text-emerald-300"
                      }`}>
                        {item.quantity}
                      </span>
                    </td>

                    <td className="p-4">
                      <div className="flex gap-2">

                        <input
                          type="number"
                          min="1"
                          value={
                            quickQty[item.id] || 1
                          }
                          onChange={(e) =>
                            setQuickQty(
                              (p) => ({
                                ...p,
                                [item.id]:
                                  e.target.value
                              })
                            )
                          }
                          className="w-20 h-10 rounded-xl bg-slate-900 border border-white/10 px-3"
                        />

                        <button
                          onClick={() =>
                            quickSell(
                              item.id
                            )
                          }
                          className="px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500"
                        >
                          <ShoppingCart size={16} />
                        </button>

                      </div>
                    </td>

                    <td className="p-4">

                      <div className="flex gap-2">

                        {isAdmin && (
                          <>
                            <button
                              onClick={() =>
                                addStock?.(
                                  item.id,
                                  1
                                )
                              }
                              className="p-2 rounded-xl bg-emerald-600/20"
                            >
                              <PackagePlus size={16} />
                            </button>

                            <button
                              className="p-2 rounded-xl bg-amber-500/20"
                            >
                              <Pencil size={16} />
                            </button>

                            <button
                              onClick={() =>
                                remove(
                                  item.id
                                )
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
                )
              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* PAGINATION */}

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

    </div>
  );
}