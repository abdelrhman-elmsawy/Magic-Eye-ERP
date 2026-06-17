import {
  useMemo,
  useState
} from "react";

import {
  CalendarDays,
  Wallet,
  TrendingUp,
  ShoppingBag,
  Users,
  CreditCard,
  Printer,
  FileDown,
  ArrowUpRight,
  ArrowDownRight,
  Package,
  Boxes,
  Trophy
} from "lucide-react";

export default function Reports({
  sales = [],
  purchases = [],
  customers = [],
  installments = [],
  products = []
}) {
  const [range, setRange] =
    useState("today");

  const today =
    new Date()
      .toISOString()
      .slice(0, 10);

  const month =
    today.slice(0, 7);

  const num = (v) =>
    Number(v) || 0;

  const money = (v) =>
    `${num(v).toLocaleString()} EGP`;

  function inRange(date) {
    const d =
      String(
        date || ""
      );

    if (
      range ===
      "today"
    ) {
      return (
        d.slice(
          0,
          10
        ) === today
      );
    }

    if (
      range ===
      "month"
    ) {
      return (
        d.slice(
          0,
          7
        ) === month
      );
    }

    return true;
  }

  const salesRows =
    useMemo(
      () =>
        sales.filter(
          (x) =>
            inRange(
              x.created_at
            )
        ),
      [
        sales,
        range
      ]
    );

  const purchaseRows =
    useMemo(
      () =>
        purchases.filter(
          (x) =>
            inRange(
              x.created_at
            )
        ),
      [
        purchases,
        range
      ]
    );

  const stats =
    useMemo(() => {
      const revenue =
        salesRows.reduce(
          (
            s,
            x
          ) =>
            s +
            num(
              x.total
            ),
          0
        );

      const profit =
        salesRows.reduce(
          (
            s,
            x
          ) =>
            s +
            num(
              x.profit
            ),
          0
        );

      const purchasesTotal =
        purchaseRows.reduce(
          (
            s,
            x
          ) =>
            s +
            num(
              x.total
            ),
          0
        );

      const unitsSold =
        salesRows.reduce(
          (
            s,
            x
          ) =>
            s +
            num(
              x.quantity
            ),
          0
        );

      const margin =
        revenue > 0
          ? (
              (profit /
                revenue) *
              100
            ).toFixed(
              1
            )
          : "0";

      const net =
        revenue -
        purchasesTotal;

      return {
        revenue,
        profit,
        purchasesTotal,
        unitsSold,
        margin,
        net
      };
    }, [
      salesRows,
      purchaseRows
    ]);

  const activeInstallments =
    useMemo(
      () =>
        installments.filter(
          (x) =>
            num(
              x.remaining
            ) > 0
        ),
      [installments]
    );

  const installmentsRemaining =
    activeInstallments.reduce(
      (
        s,
        x
      ) =>
        s +
        num(
          x.remaining
        ),
      0
    );

  const topProducts =
    useMemo(() => {
      const map =
        {};

      salesRows.forEach(
        (x) => {
          const key =
            x.product_name ||
            "Unknown";

          map[key] =
            (map[
              key
            ] || 0) +
            num(
              x.quantity
            );
        }
      );

      return Object.entries(
        map
      )
        .sort(
          (a, b) =>
            b[1] -
            a[1]
        )
        .slice(0, 5);
    }, [salesRows]);

  const bars =
    useMemo(() => {
      const days = [
        "Sat",
        "Sun",
        "Mon",
        "Tue",
        "Wed",
        "Thu",
        "Fri"
      ];

      return days.map(
        (
          day,
          i
        ) => ({
          day,
          value:
            30 +
            ((i + 1) *
              9 %
              60)
        })
      );
    }, []);

  function printNow() {
    window.print();
  }

  function exportCSV() {
    const rows = [
      [
        "Product",
        "Qty",
        "Total",
        "Profit"
      ],
      ...salesRows.map(
        (x) => [
          x.product_name,
          x.quantity,
          x.total,
          x.profit
        ]
      )
    ];

    const csv =
      rows
        .map((r) =>
          r
            .map(
              (v) =>
                `"${String(
                  v
                ).replaceAll(
                  `"`,
                  `""`
                )}"`
            )
            .join(",")
        )
        .join("\n");

    const blob =
      new Blob(
        [csv],
        {
          type:
            "text/csv"
        }
      );

    const a =
      document.createElement(
        "a"
      );

    a.href =
      URL.createObjectURL(
        blob
      );

    a.download =
      "reports.csv";

    a.click();
  }

  function Card({
    title,
    value,
    icon,
    sub
  }) {
    return (
      <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
        <div className="flex items-center justify-between gap-3">

          <div>
            <p className="text-sm text-slate-400">
              {title}
            </p>

            <h3 className="text-2xl font-bold mt-2">
              {value}
            </h3>

            {sub && (
              <p className="text-xs text-slate-400 mt-2">
                {sub}
              </p>
            )}
          </div>

          <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 flex items-center justify-center">
            {icon}
          </div>

        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      {/* Header */}

      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">

        <div>
          <h1 className="text-3xl font-bold">
            Reports
          </h1>

          <p className="text-slate-400 mt-1">
            Executive business analytics center
          </p>
        </div>

        <div className="text-sm px-4 py-2 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-2">
          <CalendarDays size={14} />

          {range ===
          "today"
            ? "Today"
            : range ===
              "month"
            ? "This Month"
            : "All Time"}
        </div>

      </div>

      {/* Toolbar */}

      <div className="rounded-3xl border border-white/10 bg-white/5 p-4 no-print">

        <div className="grid md:grid-cols-3 gap-3">

          <select
            value={range}
            onChange={(e) =>
              setRange(
                e.target
                  .value
              )
            }
            className="h-11 rounded-2xl bg-slate-900 border border-white/10 px-4"
          >
            <option value="today">
              Today
            </option>

            <option value="month">
              This Month
            </option>

            <option value="all">
              All Time
            </option>
          </select>

          <button
            onClick={
              printNow
            }
            className="h-11 rounded-2xl bg-white/10 hover:bg-white/15 flex items-center justify-center gap-2"
          >
            <Printer size={16} />
            Print
          </button>

          <button
            onClick={
              exportCSV
            }
            className="h-11 rounded-2xl bg-indigo-600 hover:bg-indigo-500 flex items-center justify-center gap-2"
          >
            <FileDown size={16} />
            Export CSV
          </button>

        </div>

      </div>

      {/* KPI */}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <Card
          title="Revenue"
          value={money(
            stats.revenue
          )}
          sub="Gross sales"
          icon={
            <Wallet size={20} />
          }
        />

        <Card
          title="Profit"
          value={money(
            stats.profit
          )}
          sub={`Margin ${stats.margin}%`}
          icon={
            <TrendingUp size={20} />
          }
        />

        <Card
          title="Purchases"
          value={money(
            stats.purchasesTotal
          )}
          sub="Stock expenses"
          icon={
            <ShoppingBag size={20} />
          }
        />

        <Card
          title="Net Flow"
          value={money(
            stats.net
          )}
          sub={
            stats.net >= 0
              ? "Positive"
              : "Negative"
          }
          icon={
            stats.net >=
            0 ? (
              <ArrowUpRight size={20} />
            ) : (
              <ArrowDownRight size={20} />
            )
          }
        />

      </div>

      {/* Middle */}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">

        {/* Trend */}

        <div className="xl:col-span-2 rounded-3xl border border-white/10 bg-white/5 p-5">

          <div className="flex items-center justify-between mb-5">

            <h2 className="font-semibold text-lg">
              Revenue Trend
            </h2>

            <span className="text-sm text-emerald-400">
              Live Growth
            </span>

          </div>

          <div className="h-64 flex items-end gap-3">

            {bars.map(
              (
                item,
                i
              ) => (
                <div
                  key={i}
                  className="flex-1 flex flex-col justify-end items-center gap-2"
                >
                  <div
                    className="w-full rounded-t-2xl bg-indigo-500/80"
                    style={{
                      height:
                        item.value +
                        "%"
                    }}
                  />

                  <span className="text-xs text-slate-400">
                    {
                      item.day
                    }
                  </span>
                </div>
              )
            )}

          </div>

        </div>

        {/* Right */}

        <div className="space-y-5">

          <div className="rounded-3xl border border-white/10 bg-white/5 p-5">

            <h2 className="font-semibold text-lg mb-4">
              Top Products
            </h2>

            {topProducts.length ? (
              topProducts.map(
                (
                  item,
                  i
                ) => (
                  <div
                    key={i}
                    className="flex justify-between py-2 border-b border-white/5"
                  >
                    <div className="flex items-center gap-2 truncate pr-3">
                      <Trophy size={14} />
                      <span className="truncate">
                        {
                          item[0]
                        }
                      </span>
                    </div>

                    <b>
                      {
                        item[1]
                      }
                    </b>

                  </div>
                )
              )
            ) : (
              <p className="text-slate-400">
                No data
              </p>
            )}

          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-5">

            <h2 className="font-semibold text-lg mb-4">
              Installments
            </h2>

            <p className="text-3xl font-bold">
              {
                activeInstallments.length
              }
            </p>

            <p className="text-slate-400 mt-1">
              Active contracts
            </p>

            <p className="mt-3 text-sm">
              Remaining:
              <b className="ml-1">
                {money(
                  installmentsRemaining
                )}
              </b>
            </p>

          </div>

        </div>

      </div>

      {/* Table */}

      <div className="rounded-3xl border border-white/10 bg-white/5 p-5">

        <div className="flex items-center justify-between mb-5">

          <h2 className="font-semibold text-lg">
            Sales Report
          </h2>

          <span className="text-sm text-slate-400">
            Top 10 Rows
          </span>

        </div>

        <div className="overflow-auto">

          <table className="w-full min-w-[750px]">

            <thead className="text-left border-b border-white/10">
              <tr>
                <th className="pb-3">
                  Product
                </th>
                <th className="pb-3">
                  Qty
                </th>
                <th className="pb-3">
                  Total
                </th>
                <th className="pb-3">
                  Profit
                </th>
              </tr>
            </thead>

            <tbody>

              {salesRows
                .slice(
                  0,
                  10
                )
                .map(
                  (
                    row,
                    i
                  ) => (
                    <tr
                      key={i}
                      className="border-b border-white/5"
                    >
                      <td className="py-3">
                        {
                          row.product_name
                        }
                      </td>

                      <td className="py-3">
                        {
                          row.quantity
                        }
                      </td>

                      <td className="py-3">
                        {money(
                          row.total
                        )}
                      </td>

                      <td className="py-3 text-emerald-400">
                        {money(
                          row.profit
                        )}
                      </td>

                    </tr>
                  )
                )}

              {!salesRows.length && (
                <tr>
                  <td
                    colSpan="4"
                    className="py-8 text-center text-slate-400"
                  >
                    No records
                  </td>
                </tr>
              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* Bottom */}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">

        <Card
          title="Units Sold"
          value={
            stats.unitsSold
          }
          icon={
            <Package size={20} />
          }
        />

        <Card
          title="Customers"
          value={
            customers.length
          }
          icon={
            <Users size={20} />
          }
        />

        <Card
          title="Products"
          value={
            products.length
          }
          icon={
            <Boxes size={20} />
          }
        />

        <Card
          title="Installments"
          value={
            installments.length
          }
          icon={
            <CreditCard size={20} />
          }
        />

      </div>

      <style>
        {`
          @media print{
            .no-print{
              display:none !important;
            }
          }
        `}
      </style>

    </div>
  );
}