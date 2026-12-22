import {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  Search,
  Trash2,
  Printer,
  CalendarDays,
  Wallet,
  TrendingUp,
  Filter,
  ChevronLeft,
  ChevronRight,
  Receipt,
  ShoppingCart,
  Sparkles,
  Clock3
} from "lucide-react";

import { num } from "../utils/numbers";
import { money } from "../utils/money";
import { formatDate } from "../utils/dates";
import PageHeader from "./ui/PageHeader";
import { isAdmin, isOperationsAdmin, canViewFinancialDetails } from "../utils/permissions";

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

export default function Sales({
  sales = [],
  user,
  onDelete,
  onPrint,
  initialSearch = ""
}) {
  const role = String(user?.role || "").trim().toLowerCase();
  const isFullAdmin = isAdmin(role);
  const isOperationsAdminUser = isOperationsAdmin(role);
  const canViewProfit = canViewFinancialDetails(role);

  const [search, setSearch] =
    useState(initialSearch);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  const [filter, setFilter] =
    useState("all");

  const [page, setPage] =
    useState(1);

  const limit = 10;

  const today =
    new Date()
      .toISOString()
      .slice(0, 10);

  const month =
    today.slice(0, 7);

  const filtered =
    useMemo(() => {
      const q =
        search
          .trim()
          .toLowerCase();

      let rows =
        sales.filter(
          (item) =>
            String(
              item.product_name || ""
            )
              .toLowerCase()
              .includes(q) ||

            String(
              item.customer_name || ""
            )
              .toLowerCase()
              .includes(q) ||

            String(
              item.barcode || ""
            ).includes(search) ||

            String(
              item.id || ""
            ).includes(search)
        );

      if (
        filter ===
        "today"
      ) {
        rows =
          rows.filter(
            (x) =>
              String(
                x.created_at || ""
              ).slice(0, 10) === today
          );
      }

      if (
        filter ===
        "month"
      ) {
        rows =
          rows.filter(
            (x) =>
              String(
                x.created_at || ""
              ).slice(0, 7) === month
          );
      }

      return rows;
    }, [
      sales,
      search,
      filter,
      today,
      month
    ]);

  useEffect(() => {
    setPage(1);
  }, [
    search,
    filter
  ]);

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

  const stats =
    useMemo(() => {
      return {
        revenue:
          filtered.reduce(
            (s, x) =>
              s +
              num(x.total),
            0
          ),

        profit:
          filtered.reduce(
            (s, x) =>
              s +
              num(x.profit),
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
          )
      };
    }, [filtered]);

  async function remove(id) {
    const ok =
      window.confirm(
        "Delete sale?"
      );

    if (!ok)
      return;

    await onDelete?.(id);
  }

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

  return (
    <div className="app-page">

      <PageHeader
        title="Sales"
        description="Smart invoices & revenue tracking"
        actions={
          <span className="px-4 py-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-sm flex items-center gap-2">
            <Sparkles size={14} />
            Live Orders
          </span>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <Card
          title="Revenue"
          value={money(
            stats.revenue
          )}
          icon={
            <Wallet size={20} />
          }
        />

        {canViewProfit && (
          <Card
            title="Profit"
            value={money(stats.profit)}
            icon={<TrendingUp size={20} />}
          />
        )}

        <Card
          title="Invoices"
          value={
            filtered.length
          }
          icon={
            <Receipt size={20} />
          }
        />

        <Card
          title="Units Sold"
          value={
            stats.qty
          }
          icon={
            <ShoppingCart size={20} />
          }
        />

      </div>

      <div className="app-toolbar p-4">

        <div className="grid md:grid-cols-3 gap-3">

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
              placeholder="Search..."
              className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 pl-10 pr-4"
            />
          </div>

          <div className="relative">
            <Filter
              size={18}
              className="absolute left-3 top-3.5 text-slate-400"
            />

            <select
              value={filter}
              onChange={(e) =>
                setFilter(
                  e.target.value
                )
              }
              className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 pl-10 pr-4"
            >
              <option value="all">
                All Sales
              </option>
              <option value="today">
                Today
              </option>
              <option value="month">
                This Month
              </option>
            </select>
          </div>

          <span
            title={typeof document !== "undefined" && document.documentElement.dir === "rtl" ? "تتزامن المبيعات لحظيًا مع الخادم" : "Sales sync automatically in real time"}
            className="h-11 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 px-4 flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-300 whitespace-nowrap shrink-0"
          >
            <CalendarDays size={16} aria-hidden="true" />
            {typeof document !== "undefined" && document.documentElement.dir === "rtl" ? "سجلات لحظية" : "Live Sync"}
          </span>

        </div>

      </div>

      <div className="app-table-surface">

        <div className="overflow-auto">

          <table className="app-data-table min-w-[1050px]">

            <thead className="bg-white/5 text-left">
              <tr>
                <th className="p-4">Product</th>
                <th className="p-4">Customer</th>
                <th className="p-4">Qty</th>
                <th className="p-4">Total</th>
                {canViewProfit && <th className="p-4">Profit</th>}
                <th className="p-4">Date</th>
                <th className="p-4">Actions</th>
              </tr>
            </thead>

            <tbody>

              {rows.map(
                (item) => (
                  <tr
                    key={item.id}
                    className="border-t border-white/5"
                  >

                    <td className="p-4">
                      {item.product_name || "—"}
                    </td>

                    <td className="p-4">
                      {item.customer_name || "Cash"}
                    </td>

                    <td className="p-4 tabular-nums">
                      {num(item.quantity)}
                    </td>

                    <td className="p-4 font-semibold tabular-nums">
                      {money(item.total)}
                    </td>

                    {canViewProfit && (
                      <td className="p-4 text-emerald-400 tabular-nums">
                        {money(item.profit)}
                      </td>
                    )}

                    <td className="p-4 text-slate-400 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <Clock3 size={14} />
                        {formatDate(
                          item.created_at
                        )}
                      </div>
                    </td>

                    <td className="p-4">
                      <div className="flex gap-2">

                        <button
                          onClick={() =>
                            onPrint?.(
                              item
                            )
                          }
                          className="p-2 rounded-xl bg-sky-600/20"
                        >
                          <Printer size={16} />
                        </button>

                        {isOperationsAdminUser && (isFullAdmin || Number(item.created_by) === Number(user?.id)) && (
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
                        )}

                      </div>
                    </td>

                  </tr>
                )
              )}

              {!rows.length && (
                <tr>
                  <td
                    colSpan={canViewProfit ? 7 : 6}
                    className="p-8 text-center text-slate-400"
                  >
                    No sales found
                  </td>
                </tr>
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

    </div>
  );
}
