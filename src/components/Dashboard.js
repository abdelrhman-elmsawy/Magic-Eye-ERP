import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Wallet,
  TrendingUp,
  CreditCard,
  AlertTriangle,
  Receipt,
  Boxes,
  Package,
  ShoppingBag
} from "lucide-react";

import api from "../api";
import { num } from "../utils/numbers";
import { money } from "../utils/money";
import { canViewFinancialDetails, canAccess } from "../utils/permissions";
import { formatDate, todayDate } from "../utils/dates";
import StatCard from "./ui/StatCard";
import PageHeader from "./ui/PageHeader";

function unwrapList(result) {
  if (result.status !== "fulfilled") return null;
  const payload = result.value?.data;
  return Array.isArray(payload?.data) ? payload.data : null;
}

export default function Dashboard({
  sales = [],
  products = [],
  purchases = [],
  installments = [],
  user,
  branchId = null
}) {
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [trend, setTrend] = useState([]);
  const [topProducts, setTopProducts] = useState(null);
  const [lowStock, setLowStock] = useState(null);
  const [inventoryHealth, setInventoryHealth] = useState(null);
  const [inventoryHealthError, setInventoryHealthError] = useState(false);
  const [performance, setPerformance] = useState(null);
  const [performanceError, setPerformanceError] = useState(false);
  const [collections, setCollections] = useState(null);
  const [collectionsError, setCollectionsError] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setSummaryLoading(true);
    setSummary(null);
    setTopProducts(null);
    setLowStock(null);
    setInventoryHealth(null);
    setInventoryHealthError(false);
    setPerformance(null);
    setPerformanceError(false);
    setCollections(null);
    setCollectionsError(false);

    async function loadDashboardData() {
      const results = await Promise.allSettled([
        api.get("/reports/stats", { signal: controller.signal }),
        api.get("/reports/chart", { signal: controller.signal }),
        api.get("/reports/top-products", { signal: controller.signal }),
        api.get("/reports/low-stock", { signal: controller.signal }),
        api.get("/reports/inventory-health", { signal: controller.signal }),
        api.get("/reports/performance", { signal: controller.signal }),
        api.get("/reports/collections", { signal: controller.signal })
      ]);

      if (controller.signal.aborted) return;

      if (results[0].status === "fulfilled") {
        setSummary(results[0].value?.data || null);
      }

      const trendRows = unwrapList(results[1]);
      if (trendRows) setTrend(trendRows);

      const topRows = unwrapList(results[2]);
      if (topRows) setTopProducts(topRows);

      const lowRows = unwrapList(results[3]);
      if (lowRows) setLowStock(lowRows);

      if (results[4].status === "fulfilled") {
        const payload = results[4].value?.data?.data;
        if (payload && typeof payload === "object") setInventoryHealth(payload);
        else setInventoryHealthError(true);
      } else {
        setInventoryHealthError(true);
      }

      if (results[5].status === "fulfilled" && results[5].value?.data?.success) {
        setPerformance(results[5].value.data.data || null);
      } else {
        setPerformanceError(true);
      }

      if (results[6].status === "fulfilled" && results[6].value?.data?.success) {
        setCollections(results[6].value.data.data || null);
      } else {
        setCollectionsError(true);
      }

      setSummaryLoading(false);
    }

    loadDashboardData();

    return () => controller.abort();
  }, [branchId, user?.id, user?.role]);

  const canViewProfit = canViewFinancialDetails(user?.role);

  const now = useMemo(() => todayDate(), []);

  const fallbackStats = useMemo(() => {
    const todaySales = sales.filter(
      (item) => String(item.created_at || "").slice(0, 10) === now.today
    );
    const monthSales = sales.filter(
      (item) => String(item.created_at || "").slice(0, 7) === now.month
    );

    return {
      todayRevenue: todaySales.reduce((sum, item) => sum + num(item.total), 0),
      monthRevenue: monthSales.reduce((sum, item) => sum + num(item.total), 0),
      todayProfit: todaySales.reduce((sum, item) => sum + num(item.profit), 0),
      products: products.length,
      stock: products.reduce((sum, item) => sum + num(item.quantity), 0),
      activeInstallments: installments.filter((item) => num(item.remaining) > 0).length,
      lowStock: products.filter(
        (item) => num(item.quantity) <= num(item.min_quantity ?? 3)
      ).length,
      purchases: purchases.reduce((sum, item) => sum + num(item.total), 0)
    };
  }, [sales, products, purchases, installments, now]);

  const metrics = {
    todayRevenue: num(summary?.todayRevenue ?? fallbackStats.todayRevenue),
    monthRevenue: num(summary?.monthRevenue ?? fallbackStats.monthRevenue),
    todayProfit: num(summary?.todayProfit ?? fallbackStats.todayProfit),
    products: num(summary?.products ?? fallbackStats.products),
    stock: num(summary?.stock ?? fallbackStats.stock),
    activeInstallments: num(summary?.activeInstallments ?? fallbackStats.activeInstallments),
    lowStock: num(summary?.lowStock ?? fallbackStats.lowStock),
    purchases: num(summary?.purchases ?? fallbackStats.purchases)
  };

  const recentSales = useMemo(
    () => sales
      .slice()
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      .slice(0, 7),
    [sales]
  );

  const fallbackTopProducts = useMemo(() => {
    const totals = new Map();
    sales.forEach((item) => {
      const name = item.product_name || "Unknown";
      const current = totals.get(name) || { product_name: name, qty: 0 };
      current.qty += num(item.quantity);
      if (canViewProfit) current.revenue = (current.revenue || 0) + num(item.total);
      totals.set(name, current);
    });
    return [...totals.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);
  }, [sales, canViewProfit]);

  const visibleTopProducts = (topProducts || fallbackTopProducts).slice(0, 5);
  const visibleLowStock = (lowStock || products
    .filter((item) => num(item.quantity) <= num(item.min_quantity ?? 3))
    .sort((a, b) => num(a.quantity) - num(b.quantity))
  ).slice(0, 6);

  const inventorySummary = inventoryHealth?.summary || null;
  const inventoryItems = inventoryHealth?.items || [];
  const isArabic = typeof document !== "undefined" && document.documentElement.dir === "rtl";

  const inventoryStatusLabels = {
    zero_stock: isArabic ? "نفد المخزون" : "Zero / negative stock",
    low_stock: isArabic ? "مخزون منخفض" : "Low stock",
    overstock: isArabic ? "مخزون زائد" : "Overstock",
    slow_moving: isArabic ? "بطيء الحركة" : "Slow moving"
  };

  function openInventoryProduct(item) {
    if (!item?.name) return;
    navigate("/products", {
      state: { globalSearchQuery: item.name }
    });
  }

  const peakRevenue = Math.max(1, ...trend.map((item) => num(item.revenue)));

  const cards = [
    { title: "Today's Revenue", value: money(metrics.todayRevenue), sub: "Sales recorded today", icon: <Wallet size={19} /> },
    { title: "Monthly Revenue", value: money(metrics.monthRevenue), sub: "Current month", icon: <Receipt size={19} /> },
    { title: "Products", value: metrics.products.toLocaleString(), sub: "Product catalog", icon: <Boxes size={19} /> },
    { title: "Active Installments", value: metrics.activeInstallments.toLocaleString(), sub: "Contracts with a balance", icon: <CreditCard size={19} /> },
    { title: "Stock Units", value: metrics.stock.toLocaleString(), sub: "Current inventory quantity", icon: <Package size={19} /> },
    { title: "Low Stock", value: metrics.lowStock.toLocaleString(), sub: "Items at or below minimum", icon: <AlertTriangle size={19} /> }
  ];

  if (canViewProfit) {
    cards.splice(2, 0, {
      title: "Today's Profit",
      value: money(metrics.todayProfit),
      sub: "Profit on today's recorded sales",
      icon: <TrendingUp size={19} />
    });
    cards.push({
      title: "Purchases",
      value: money(metrics.purchases),
      sub: "Recorded purchase total",
      icon: <ShoppingBag size={19} />
    });
  }

  return (
    <div className="app-page">
      <PageHeader
        eyebrow="Overview"
        title="Dashboard"
        description="A clear view of sales, stock and day-to-day operations."
      />

      <div className="app-kpi-grid">
        {cards.map((card) => (
          <StatCard
            key={card.title}
            title={card.title}
            value={summaryLoading ? "…" : card.value}
            sub={card.sub}
            icon={card.icon}
          />
        ))}
      </div>

      <section className="app-surface app-section" aria-labelledby="inventory-health-heading">
        <div className="app-section-heading">
          <div>
            <h2 id="inventory-health-heading" className="app-section-title">
              {isArabic ? "صحة المخزون" : "Inventory health"}
            </h2>
            <p className="app-section-description">
              {isArabic
                ? "مؤشرات تشغيلية مبنية على رصيد المخزون وحركة البيع الفعلية"
                : "Operational signals based on on-hand stock and recorded sales"}
            </p>
          </div>
          <span className="text-xs text-slate-400">
            {inventoryHealth?.asOfDate || (isArabic ? "جارٍ التحميل" : "Loading")}
          </span>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-5">
          {[
            {
              key: "zeroStockProducts",
              label: isArabic ? "نفد المخزون" : "Zero stock",
              value: inventorySummary?.zeroStockProducts
            },
            {
              key: "lowStockProducts",
              label: isArabic ? "مخزون منخفض" : "Low stock",
              value: inventorySummary?.lowStockProducts
            },
            {
              key: "overstockProducts",
              label: isArabic ? "مخزون زائد" : "Overstock",
              value: inventorySummary?.overstockProducts
            },
            {
              key: "slowMovingProducts",
              label: isArabic ? "بطيء الحركة" : "Slow moving",
              value: inventorySummary?.slowMovingProducts
            }
          ].map((metric) => (
            <div key={metric.key} className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-xs text-slate-400">{metric.label}</p>
              <p className="mt-1 text-2xl font-bold app-number">
                {metric.value === undefined ? "—" : metric.value.toLocaleString()}
              </p>
            </div>
          ))}
        </div>

        {inventoryHealthError ? (
          <div className="app-empty-state" role="alert">
            {isArabic ? "تعذر تحميل تحليل المخزون. حدّث الصفحة لإعادة المحاولة." : "Inventory analysis could not be loaded. Refresh the dashboard to retry."}
          </div>
        ) : inventoryItems.length === 0 ? (
          <div className="app-empty-state">
            {summaryLoading
              ? (isArabic ? "جارٍ تحليل حركة المخزون..." : "Analyzing inventory movement…")
              : (isArabic ? "لا توجد أصناف تحتاج إلى متابعة وفق القواعد الحالية." : "No products currently match the inventory attention rules.")}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="app-data-table min-w-[720px]">
              <thead>
                <tr>
                  <th>{isArabic ? "المنتج" : "Product"}</th>
                  <th>{isArabic ? "الحالة" : "Status"}</th>
                  <th>{isArabic ? "المتاح" : "On hand"}</th>
                  <th>{isArabic ? "المباع آخر 30 يومًا" : "Sold · 30 days"}</th>
                  <th>{isArabic ? "مؤشر الحركة" : "Movement signal"}</th>
                  <th>{isArabic ? "إجراء" : "Action"}</th>
                </tr>
              </thead>
              <tbody>
                {inventoryItems.slice(0, 10).map((item) => (
                  <tr key={item.id}>
                    <td className="font-semibold">{item.name}</td>
                    <td>
                      <span className="rounded-lg bg-white/5 px-2 py-1 text-xs">
                        {inventoryStatusLabels[item.status] || item.status}
                      </span>
                    </td>
                    <td className="app-number">{num(item.quantity)}</td>
                    <td className="app-number">{num(item.unitsSold30)}</td>
                    <td className="text-sm text-slate-400">
                      {item.status === "overstock"
                        ? (isArabic ? `تغطية ${item.stockCoverageDays} يومًا` : `${item.stockCoverageDays} days cover`)
                        : item.status === "slow_moving"
                          ? (isArabic ? `آخر بيع منذ ${item.daysSinceLastSale} يومًا` : `Last sale ${item.daysSinceLastSale} days ago`)
                          : item.status === "low_stock"
                            ? (isArabic ? `الحد الأدنى ${item.minQuantity}` : `Minimum ${item.minQuantity}`)
                            : (isArabic ? "لا توجد وحدات متاحة" : "No units available")}
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => openInventoryProduct(item)}
                        className="text-sm font-semibold text-indigo-300 hover:text-indigo-200"
                        aria-label={isArabic ? `فتح ${item.name} في المنتجات` : `Open ${item.name} in Products`}
                      >
                        {isArabic ? "فتح المنتج" : "Open product"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-4 text-xs text-slate-500">
          {isArabic
            ? "القواعد: المخزون المنخفض عند بلوغ الحد الأدنى المحدد؛ المخزون الزائد عند تغطية تتجاوز 60 يومًا وفق مبيعات آخر 30 يومًا؛ وبطيء الحركة عند مرور 30 يومًا على آخر بيع. الأصناف بلا سجل بيع لا تُصنّف تلقائيًا."
            : "Rules: low stock means at/below the configured minimum; overstock means more than 60 days of cover at the trailing 30-day sales rate; slow-moving means no recorded sale for at least 30 days. Items with no sales history are not automatically classified."}
        </p>
      </section>


      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <section className="app-surface app-section" aria-labelledby="performance-heading">
          <div className="app-section-heading">
            <div>
              <h2 id="performance-heading" className="app-section-title">
                {isArabic ? "أداء المبيعات والمشتريات" : "Sales & purchasing performance"}
              </h2>
              <p className="app-section-description">
                {performance
                  ? (isArabic
                    ? `الفترة ${performance.current.startDate} إلى ${performance.current.endDate} مقارنة بالفترة السابقة بنفس المدة`
                    : `${performance.current.startDate} – ${performance.current.endDate} compared with the previous ${performance.days}-day period`)
                  : (isArabic ? "مقارنة الفترات من بيانات المعاملات المسجلة" : "Period comparison from recorded transactions")}
              </p>
            </div>
          </div>
          {performanceError ? (
            <div className="app-empty-state" role="alert">
              {isArabic ? "تعذر تحميل مقارنة الأداء." : "Performance comparison could not be loaded."}
            </div>
          ) : !performance ? (
            <div className="app-empty-state">{summaryLoading ? "Loading performance…" : "No performance data."}</div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <p className="text-xs text-slate-400">{isArabic ? "المبيعات — الفترة الحالية" : "Sales · current period"}</p>
                  {performance.current.sales ? (
                    <>
                      <p className="mt-2 text-xl font-bold app-number">{money(performance.current.sales.revenue)}</p>
                      <p className="text-xs text-slate-400">{num(performance.current.sales.transactions)} {isArabic ? "معاملة" : "transactions"} · {num(performance.current.sales.units)} {isArabic ? "وحدة" : "units"}</p>
                      <p className="mt-2 text-xs text-slate-400">{isArabic ? "السابق" : "Previous"}: {money(performance.previous.sales?.revenue)}</p>
                    </>
                  ) : <p className="mt-2 text-sm text-slate-400">{isArabic ? "غير متاح حسب الصلاحية" : "Not available for this role"}</p>}
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <p className="text-xs text-slate-400">{isArabic ? "المشتريات — الفترة الحالية" : "Purchases · current period"}</p>
                  {performance.current.purchases ? (
                    <>
                      <p className="mt-2 text-xl font-bold app-number">
                        {performance.current.purchases.total === null
                          ? (isArabic ? "القيمة محجوبة" : "Value restricted")
                          : money(performance.current.purchases.total)}
                      </p>
                      <p className="text-xs text-slate-400">{num(performance.current.purchases.transactions)} {isArabic ? "معاملة" : "transactions"} · {num(performance.current.purchases.units)} {isArabic ? "وحدة" : "units"}</p>
                      <p className="mt-2 text-xs text-slate-400">
                        {isArabic ? "السابق" : "Previous"}: {performance.previous.purchases?.total === null ? (isArabic ? "محجوب" : "Restricted") : money(performance.previous.purchases?.total)}
                      </p>
                    </>
                  ) : <p className="mt-2 text-sm text-slate-400">{isArabic ? "غير متاح حسب الصلاحية" : "Not available for this role"}</p>}
                </div>
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold">{isArabic ? "حركة المنتجات في الفترة الحالية" : "Product movement · current period"}</h3>
                {!Array.isArray(performance.productMovement) ? (
                  <p className="text-sm text-slate-400">{isArabic ? "بيانات المنتجات غير متاحة." : "Product movement is not available for this role."}</p>
                ) : performance.productMovement.length === 0 ? (
                  <p className="app-empty-state">{isArabic ? "لا توجد حركة مسجلة في هذه الفترة." : "No product movement recorded in this period."}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="app-data-table min-w-[420px]">
                      <thead><tr>
                        <th>{isArabic ? "المنتج" : "Product"}</th>
                        <th>{isArabic ? "المباع" : "Sold"}</th>
                        <th>{isArabic ? "المشتَرى" : "Purchased"}</th>
                        <th>{isArabic ? "المشتَرى ناقص المباع" : "Purchased − sold"}</th>
                      </tr></thead>
                      <tbody>
                        {performance.productMovement.slice(0, 8).map((item) => (
                          <tr key={item.id}>
                            <td className="font-semibold">{item.name}</td>
                            <td className="app-number">{item.salesUnits === null ? "—" : num(item.salesUnits)}</td>
                            <td className="app-number">{item.purchaseUnits === null ? "—" : num(item.purchaseUnits)}</td>
                            <td className="app-number">{item.netUnits === null ? "—" : num(item.netUnits)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        <section className="app-surface app-section" aria-labelledby="collections-heading">
          <div className="app-section-heading">
            <div>
              <h2 id="collections-heading" className="app-section-title">
                {isArabic ? "ملخص التحصيل والأقساط" : "Collections & installments"}
              </h2>
              <p className="app-section-description">
                {isArabic ? "لقطة من الأرصدة الحالية للعقود" : "Snapshot of current contract balances"}
              </p>
            </div>
            {canAccess(user?.role, "installments") && (
              <button
                type="button"
                onClick={() => navigate("/installments")}
                className="text-sm font-semibold text-indigo-400 hover:text-indigo-300"
              >
                {isArabic ? "فتح الأقساط" : "Open installments"}
              </button>
            )}
          </div>
          {collectionsError ? (
            <div className="app-empty-state" role="alert">
              {isArabic ? "تعذر تحميل ملخص التحصيل." : "Collections summary could not be loaded."}
            </div>
          ) : !collections ? (
            <div className="app-empty-state">{summaryLoading ? "Loading collections…" : "No collections summary."}</div>
          ) : !collections.available ? (
            <div className="app-empty-state">
              {isArabic ? "هذا الملخص غير متاح لدور المستخدم الحالي." : collections.reason || "Installment access is not available for this role."}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: isArabic ? "العقود" : "Contracts", value: collections.contracts.total },
                  { label: isArabic ? "نشطة" : "Active", value: collections.contracts.active },
                  { label: isArabic ? "مسددة" : "Settled", value: collections.contracts.settled }
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <p className="text-xs text-slate-400">{item.label}</p>
                    <p className="mt-1 text-xl font-bold app-number">{num(item.value).toLocaleString()}</p>
                  </div>
                ))}
              </div>
              {collections.balances ? (
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 p-3">
                    <p className="text-xs text-slate-400">{isArabic ? "إجمالي المدفوع بالعقود" : "Paid recorded on contracts"}</p>
                    <p className="mt-1 font-bold app-number">{money(collections.balances.paidToDate)}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 p-3">
                    <p className="text-xs text-slate-400">{isArabic ? "الرصيد المتبقي" : "Remaining balance"}</p>
                    <p className="mt-1 font-bold app-number">{money(collections.balances.remainingBalance)}</p>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-400">
                  {isArabic ? "إجماليات المبالغ مخفية وفق صلاحية الدور." : "Financial totals are hidden by the current role policy."}
                </p>
              )}
              {num(collections.contracts.inconsistent) > 0 && (
                <p className="mt-3 text-sm text-amber-300">
                  {isArabic
                    ? `يوجد ${num(collections.contracts.inconsistent)} عقد بأرصدة غير متطابقة؛ لا تُحتسب ضمن العقود المسددة.`
                    : `${num(collections.contracts.inconsistent)} contract(s) have inconsistent recorded balances and are not counted as settled.`}
                </p>
              )}
              <div className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm">
                <p className="font-semibold">{isArabic ? "تواريخ الاستحقاق غير متاحة" : "Due-date schedule unavailable"}</p>
                <p className="mt-1 text-slate-400">
                  {isArabic
                    ? "النظام الحالي يحفظ رصيد العقد المجمع فقط، ولا يحفظ تواريخ استحقاق الأقساط أو سجل كل دفعة؛ لذلك لا يتم اختراع مبالغ مستحقة أو متأخرة."
                    : collections.schedule.reason + " Due and overdue amounts are intentionally not estimated."}
                </p>
              </div>
            </>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_0.9fr] gap-5">
        <section className="app-surface app-section">
          <div className="app-section-heading">
            <div>
              <h2 className="app-section-title">Sales trend</h2>
              <p className="app-section-description">Daily revenue over the last seven days</p>
            </div>
          </div>

          {trend.length === 0 ? (
            <div className="app-empty-state">
              {summaryLoading ? "Loading recent sales…" : "No sales recorded in the last seven days."}
            </div>
          ) : (
            <div className="app-trend-chart" role="img" aria-label="Daily sales revenue">
              {trend.map((item) => {
                const value = num(item.revenue);
                const height = Math.max(4, (value / peakRevenue) * 100);
                const day = new Date(String(item.day) + "T12:00:00");
                return (
                  <div className="app-trend-column" key={item.day} title={String(item.day) + ": " + money(value)}>
                    <span className="app-list-secondary app-number">{value ? money(value) : "—"}</span>
                    <div className="app-trend-bar-track">
                      <div className="app-trend-bar" style={{ height: height + "%" }} />
                    </div>
                    <span className="app-trend-label">
                      {day.toLocaleDateString(undefined, { weekday: "short" })}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="app-surface app-section">
          <div className="app-section-heading">
            <div>
              <h2 className="app-section-title">Low stock attention</h2>
              <p className="app-section-description">Products requiring a stock check</p>
            </div>
            <span className="text-sm font-bold text-amber-500">{metrics.lowStock}</span>
          </div>

          {visibleLowStock.length === 0 ? (
            <div className="app-empty-state">No low-stock products found.</div>
          ) : (
            <div>
              {visibleLowStock.map((item) => (
                <div className="app-list-row" key={item.id}>
                  <div className="min-w-0">
                    <p className="app-list-primary truncate">{item.name}</p>
                    <p className="app-list-secondary">Minimum: {num(item.min_quantity)}</p>
                  </div>
                  <span className="app-number text-amber-500 font-bold">{num(item.quantity)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_0.9fr] gap-5">
        <section className="app-table-surface">
          <div className="app-section p-4 pb-2">
            <div className="app-section-heading mb-0">
              <div>
                <h2 className="app-section-title">Recent sales</h2>
                <p className="app-section-description">Latest recorded transactions</p>
              </div>
            </div>
          </div>
          {recentSales.length === 0 ? (
            <div className="app-empty-state">No sales to display yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="app-data-table min-w-[620px]">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Customer</th>
                    <th>Qty</th>
                    <th>Total</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSales.map((item) => (
                    <tr key={item.id}>
                      <td className="font-semibold">{item.product_name || "—"}</td>
                      <td>{item.customer_name || "Cash"}</td>
                      <td className="app-number">{num(item.quantity)}</td>
                      <td className="app-number font-semibold">{money(item.total)}</td>
                      <td className="whitespace-nowrap">{formatDate(item.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="app-surface app-section">
          <div className="app-section-heading">
            <div>
              <h2 className="app-section-title">Top products</h2>
              <p className="app-section-description">Ranked by units sold</p>
            </div>
          </div>

          {visibleTopProducts.length === 0 ? (
            <div className="app-empty-state">Sales data will appear here.</div>
          ) : (
            <div>
              {visibleTopProducts.map((item, index) => (
                <div className="app-list-row" key={item.product_name || item.name || index}>
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-indigo-500/10 text-xs font-bold text-indigo-500">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="app-list-primary truncate">{item.product_name || item.name || "Unknown"}</p>
                      <p className="app-list-secondary">{num(item.qty)} units sold</p>
                    </div>
                  </div>
                  {canViewProfit && <span className="app-number text-sm">{money(item.revenue)}</span>}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
