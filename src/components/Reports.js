import { useEffect, useMemo, useState } from "react";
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

import api from "../api";
import { num } from "../utils/numbers";
import { money } from "../utils/money";
import StatCard from "./ui/StatCard"; // Import centralized StatCard
import PageHeader from "./ui/PageHeader";
import ReorderReport from "./ReorderReport";
import AccountingReports from "./AccountingReports";
import { canViewFinancialDetails as roleCanViewFinancialDetails } from "../utils/permissions";
import {
  buildDailySalesTrend,
  buildReportCsv,
  filterRowsByDateRange,
  getPresetDateRange
} from "../../shared/reporting.mjs";

export default function Reports({
  sales = [],
  purchases = [],
  customers = [],
  installments = [],
  products = [],
  user,
  branchId
}) {
  const role = String(user?.role || "").trim().toLowerCase();
  const canViewFinancialDetails = roleCanViewFinancialDetails(role);
  const [range, setRange] = useState("today");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [performance, setPerformance] = useState(null);
  const [performanceLoading, setPerformanceLoading] = useState(false);
  const [performanceError, setPerformanceError] = useState("");
  const selectedDateRange = range === "custom"
    ? { startDate: customStart, endDate: customEnd }
    : getPresetDateRange(range);

  const customRangeReady = range !== "custom" || (Boolean(customStart) && Boolean(customEnd));

  useEffect(() => {
    if (!customRangeReady || range === "all") {
      setPerformance(null);
      setPerformanceError("");
      setPerformanceLoading(false);
      return undefined;
    }

    let cancelled = false;
    setPerformanceLoading(true);
    setPerformanceError("");

    api.get("/reports/sales-purchasing-performance", {
      params: {
        startDate: selectedDateRange.startDate,
        endDate: selectedDateRange.endDate
      }
    }).then((response) => {
      if (cancelled) return;
      const payload = response?.data;
      if (!payload?.success || !payload?.current || !payload?.previous) {
        throw new Error("Invalid performance report response");
      }
      setPerformance(payload);
    }).catch((error) => {
      if (cancelled) return;
      setPerformance(null);
      setPerformanceError(error?.response?.data?.message || "Unable to load the complete performance summary.");
    }).finally(() => {
      if (!cancelled) setPerformanceLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [branchId, range, selectedDateRange.startDate, selectedDateRange.endDate, customRangeReady]);


  const salesRows = useMemo(
    () => customRangeReady
      ? filterRowsByDateRange(sales, selectedDateRange.startDate, selectedDateRange.endDate)
      : [],
    [sales, selectedDateRange.startDate, selectedDateRange.endDate, customRangeReady]
  );

  const purchaseRows = useMemo(
    () => customRangeReady
      ? filterRowsByDateRange(purchases, selectedDateRange.startDate, selectedDateRange.endDate)
      : [],
    [purchases, selectedDateRange.startDate, selectedDateRange.endDate, customRangeReady]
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

  const reportStats = performance ? {
    ...stats,
    revenue: performance.current.revenue,
    profit: performance.current.profit ?? stats.profit,
    purchasesTotal: performance.current.purchaseSpend ?? stats.purchasesTotal,
    unitsSold: performance.current.unitsSold,
    margin: String(performance.current.marginPercent ?? stats.margin),
    net: performance.current.netAfterPurchases ?? stats.net
  } : stats;

  const comparisonLabel = (key) => {
    const change = performance?.changes?.[key];
    if (change === undefined) return "";
    if (change === null) return "No previous baseline";
    if (change === 0) return "No change vs previous period";
    return `${change > 0 ? "+" : ""}${change}% vs previous period`;
  };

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

  const bars = performance?.trend?.length
    ? performance.trend.map((item) => ({ date: item.day, total: num(item.revenue) }))
    : buildDailySalesTrend(salesRows, 7);
  const maxTrend = Math.max(1, ...bars.map((item) => item.total));

  function printNow() {
    if (typeof window !== "undefined") window.print();
  }

  function exportCSV() {
    if (typeof document === "undefined" || typeof URL === "undefined") return;
    const csv = buildReportCsv(salesRows, canViewFinancialDetails);
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "magic-eye-sales-report.csv";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  return (
    <div className="app-page">

      {/* Header */}

      <PageHeader
        title="Reports"
        description="Executive business analytics center"
        actions={
          <span className="text-sm px-4 py-2 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-2">
            <CalendarDays size={14} />
            {range === "today" ? "Today" :
              range === "month" ? "This Month" :
              range === "last7" ? "Last 7 Days" :
              range === "last30" ? "Last 30 Days" :
              range === "custom" ? "Custom Range" : "All Time"}
          </span>
        }
      />

      {/* Toolbar */}

      <div className="app-toolbar p-4 no-print">

        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">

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

            <option value="month">This Month</option>
            <option value="last7">Last 7 Days</option>
            <option value="last30">Last 30 Days</option>
            <option value="custom">Custom Range</option>
            <option value="all">All Time</option>
          </select>

          {range === "custom" && (
            <>
              <input
                type="date"
                aria-label="Start date"
                value={customStart}
                max={customEnd || undefined}
                onChange={(event) => setCustomStart(event.target.value)}
                className="h-11 rounded-2xl bg-slate-900 border border-white/10 px-3"
              />
              <input
                type="date"
                aria-label="End date"
                value={customEnd}
                min={customStart || undefined}
                onChange={(event) => setCustomEnd(event.target.value)}
                className="h-11 rounded-2xl bg-slate-900 border border-white/10 px-3"
              />
            </>
          )}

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

      {performanceError && (
        <div className="app-empty-state no-print" role="status">{performanceError} Showing locally loaded records where available.</div>
      )}
      {performanceLoading && (
        <div className="text-xs text-slate-400 no-print" role="status">Refreshing complete period totals…</div>
      )}

      {/* KPI */}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <StatCard // Using centralized StatCard
          title="Revenue"
          value={money(
            reportStats.revenue
          )}
          sub={comparisonLabel("revenue") || "Gross sales"}
          icon={
            <Wallet size={20} />
          }
        />

        {canViewFinancialDetails && (
          <StatCard
            title="Profit"
            value={money(reportStats.profit)}
            sub={performance ? `Margin ${reportStats.margin}% · ${comparisonLabel("profit")}` : `Margin ${reportStats.margin}%`}
            icon={<TrendingUp size={20} />}
          />
        )}

        {canViewFinancialDetails && (
          <StatCard
            title="Purchases"
            value={money(reportStats.purchasesTotal)}
            sub={comparisonLabel("purchaseSpend") || "Stock expenses"}
            icon={<ShoppingBag size={20} />}
          />
        )}

        {canViewFinancialDetails && (
          <StatCard
            title="Net Flow"
            value={money(reportStats.net)}
            sub={performance ? comparisonLabel("netAfterPurchases") : (reportStats.net >= 0 ? "Positive" : "Negative")}
            icon={reportStats.net >= 0 ? <ArrowUpRight size={20} /> : <ArrowDownRight size={20} />}
          />
        )}

      </div>

      {/* Middle */}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">

        {/* Trend */}

        <div className="xl:col-span-2 app-surface app-section">

          <div className="flex items-center justify-between mb-5">

            <h2 className="font-semibold text-lg">
              Revenue Trend
            </h2>

            <span className="text-sm text-emerald-400">
              {performance ? "Selected Period" : "Last 7 Days"}
            </span>

          </div>

          {bars.every((item) => Number(item.total || 0) === 0) ? (
            <div className="h-64 flex items-center justify-center rounded-2xl border border-dashed border-white/10 text-sm text-slate-400">
              No sales data for this period
            </div>
          ) : (
            <div className="h-64 flex items-end gap-3">
              {bars.map((item, i) => (
                <div
                  key={i}
                  className="flex-1 flex flex-col justify-end items-center gap-2"
                >
                  <div
                    className="w-full rounded-t-2xl bg-indigo-500/80"
                    title={`${item.date}: ${money(item.total)}`}
                    style={{ height: `${item.total > 0 ? Math.max(3, (item.total / maxTrend) * 100) : 0}%` }}
                  />

                  <span className="text-xs text-slate-400">
                    {item.date.slice(5)}
                  </span>
                </div>
              ))}
            </div>
          )}

        </div>

        {/* Right */}

        <div className="space-y-5">

          <div className="app-surface app-section">

            <h2 className="font-semibold text-lg mb-4">
              Top Products
            </h2>

            {(performance?.topProducts?.length ? performance.topProducts.map((item) => [item.name, item.unitsSold]) : topProducts).length ? (
              (performance?.topProducts?.length ? performance.topProducts.map((item) => [item.name, item.unitsSold]) : topProducts).map(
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

          <div className="app-surface app-section">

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

      {performance?.purchaseTrend?.length > 0 && (
        <section className="app-surface app-section">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-semibold text-lg">Purchasing Trend</h2>
              <p className="text-sm text-slate-400">{canViewFinancialDetails ? "Recorded purchase spend during the selected period" : "Purchased units during the selected period"}</p>
            </div>
            <span className="text-sm text-indigo-300">{comparisonLabel("purchaseSpend")}</span>
          </div>
          <div className="h-48 flex items-end gap-3">
            {performance.purchaseTrend.map((item) => {
              const spend = canViewFinancialDetails ? num(item.spend) : num(item.units);
              const peak = Math.max(1, ...performance.purchaseTrend.map((entry) => canViewFinancialDetails ? num(entry.spend) : num(entry.units)));
              return (
                <div key={item.day} className="flex-1 flex flex-col justify-end items-center gap-2 min-w-0">
                  <div
                    className="w-full rounded-t-xl bg-amber-500/70"
                    title={canViewFinancialDetails ? `${item.day}: ${money(spend)}` : `${item.day}: ${spend} units`}
                    style={{ height: `${spend > 0 ? Math.max(3, (spend / peak) * 100) : 0}%` }}
                  />
                  <span className="text-xs text-slate-400">{String(item.day).slice(5)}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Table */}

      <div className="app-table-surface app-section">

        <div className="flex items-center justify-between mb-5">

          <h2 className="font-semibold text-lg">
            Sales Report
          </h2>

          <span className="text-sm text-slate-400">
            All Rows
          </span>

        </div>

        <div className="overflow-auto">

          <table className="app-data-table min-w-[750px]">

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
                {canViewFinancialDetails && <th className="pb-3">Profit</th>}
              </tr>
            </thead>

            <tbody>

              {salesRows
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

                      {canViewFinancialDetails && (
                        <td className="py-3 text-emerald-400">{money(row.profit)}</td>
                      )}

                    </tr>
                  )
                )}

              {!salesRows.length && (
                <tr>
                  <td
                    colSpan={canViewFinancialDetails ? 4 : 3}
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

        <StatCard // Using centralized StatCard
          title="Units Sold"
          value={
            reportStats.unitsSold
          }
          icon={
            <Package size={20} />
          }
        />

        <StatCard // Using centralized StatCard
          title="Customers"
          value={
            customers.length
          }
          icon={
            <Users size={20} />
          }
        />

        <StatCard // Using centralized StatCard
          title="Products"
          value={
            products.length
          }
          icon={
            <Boxes size={20} />
          }
        />

        <StatCard // Using centralized StatCard
          title="Installments"
          value={
            installments.length
          }
          icon={
            <CreditCard size={20} />
          }
        />

      </div>

      <ReorderReport branchId={branchId} />
      {canViewFinancialDetails && <AccountingReports branchId={branchId} />}

      <style>
        {`
          @page { size: landscape; margin: 12mm; }
          @media print {
            .no-print { display: none !important; }
            .app-page { color: #111827 !important; background: #fff !important; }
            .app-surface, .app-table-surface { break-inside: avoid; box-shadow: none !important; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border-bottom: 1px solid #d1d5db !important; color: #111827 !important; }
          }
        `}
      </style>

    </div>
  );
}
