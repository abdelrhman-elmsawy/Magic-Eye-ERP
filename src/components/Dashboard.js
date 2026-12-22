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
import KpiTile from "./ui/KpiTile";
import PageHeader from "./ui/PageHeader";
import LegacyRecordsBanner from "./ui/LegacyRecordsBanner";
import { computeFallbackStats, mergeDashboardMetrics, unwrapList } from "./dashboard/helpers";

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
  const [collections, setCollections] = useState(null);
  const [collectionsError, setCollectionsError] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [inventoryFilter, setInventoryFilter] = useState("all");
  const [activeTrendDay, setActiveTrendDay] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setSummaryLoading(true);
    setSummary(null);
    setTopProducts(null);
    setLowStock(null);
    setInventoryHealth(null);
    setInventoryHealthError(false);
    setCollections(null);
    setCollectionsError(false);

    async function loadDashboardData() {
      const results = await Promise.allSettled([
        api.get("/reports/stats", { signal: controller.signal }),
        api.get("/reports/chart", { signal: controller.signal }),
        api.get("/reports/top-products", { signal: controller.signal }),
        api.get("/reports/low-stock", { signal: controller.signal }),
        api.get("/reports/inventory-health", { signal: controller.signal }),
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
        setCollections(results[5].value.data.data || null);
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

  const fallbackStats = useMemo(
    () => computeFallbackStats({ sales, products, purchases, installments, now }),
    [sales, products, purchases, installments, now]
  );

  const metrics = mergeDashboardMetrics(summary, fallbackStats);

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
  const filteredInventoryItems = useMemo(() => {
    if (inventoryFilter === "all") return inventoryItems;
    return inventoryItems.filter((item) => item.status === inventoryFilter);
  }, [inventoryItems, inventoryFilter]);
  const activeTrendPoint = useMemo(() => {
    if (!trend.length) return null;
    if (activeTrendDay) {
      const match = trend.find((item) => String(item.day) === activeTrendDay);
      if (match) return match;
    }
    return trend[trend.length - 1];
  }, [trend, activeTrendDay]);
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

  const revenueSparkline = useMemo(
    () => (trend.length >= 2 ? trend.map((item) => num(item.revenue)) : null),
    [trend]
  );

  const canCreateSale = canAccess(user?.role, "sales");
  const canCreateProduct = canAccess(user?.role, "products");
  const isFreshWorkspace = !summaryLoading && metrics.products === 0 && sales.length === 0;

  const cards = [
    {
      title: isArabic ? "إيرادات اليوم" : "Today's Revenue",
      value: money(metrics.todayRevenue),
      sub: isArabic ? "المبيعات المسجلة اليوم" : "Sales recorded today",
      icon: <Wallet size={19} />,
      tone: "sky",
      sparkline: revenueSparkline
    },
    {
      title: isArabic ? "إيرادات الشهر" : "Monthly Revenue",
      value: money(metrics.monthRevenue),
      sub: isArabic ? "الشهر الحالي" : "Current month",
      icon: <Receipt size={19} />,
      tone: "mint",
      sparkline: revenueSparkline
    },
    {
      title: isArabic ? "المنتجات" : "Products",
      value: metrics.products.toLocaleString(),
      sub: isArabic ? "كتالوج المنتجات" : "Product catalog",
      icon: <Boxes size={19} />,
      tone: "glass"
    },
    {
      title: isArabic ? "الأقساط النشطة" : "Active Installments",
      value: metrics.activeInstallments.toLocaleString(),
      sub: isArabic ? "عقود برصيد متبقٍ" : "Contracts with a balance",
      icon: <CreditCard size={19} />,
      tone: "lemon"
    },
    {
      title: isArabic ? "وحدات المخزون" : "Stock Units",
      value: metrics.stock.toLocaleString(),
      sub: isArabic ? "إجمالي الكمية المتاحة" : "Current inventory quantity",
      icon: <Package size={19} />,
      tone: "glass"
    },
    {
      title: isArabic ? "مخزون منخفض" : "Low Stock",
      value: metrics.lowStock.toLocaleString(),
      sub: isArabic ? "أصناف عند أو أقل من الحد الأدنى" : "Items at or below minimum",
      icon: <AlertTriangle size={19} />,
      tone: "coral"
    }
  ];

  if (canViewProfit) {
    cards.splice(2, 0, {
      title: isArabic ? "أرباح اليوم" : "Today's Profit",
      value: money(metrics.todayProfit),
      sub: isArabic ? "الربح من مبيعات اليوم المسجلة" : "Profit on today's recorded sales",
      icon: <TrendingUp size={19} />,
      tone: "ocean"
    });
    cards.push({
      title: isArabic ? "المشتريات" : "Purchases",
      value: money(metrics.purchases),
      sub: isArabic ? "إجمالي المشتريات المسجلة" : "Recorded purchase total",
      icon: <ShoppingBag size={19} />,
      tone: "glass"
    });
  }

  return (
    <div className="app-page">
      <PageHeader
        eyebrow={isArabic ? "نظرة عامة" : "Overview"}
        title={isArabic ? "لوحة التحكم" : "Dashboard"}
        description={isArabic ? "رؤية واضحة للمبيعات والمخزون والعمليات اليومية." : "A clear view of sales, stock and day-to-day operations."}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {canCreateProduct && (
              <button
                type="button"
                onClick={() => navigate("/products")}
                className="gray-btn shrink-0 whitespace-nowrap"
              >
                {isArabic ? "+ إضافة منتج" : "+ Add Product"}
              </button>
            )}
            {canCreateSale && (
              <button
                type="button"
                onClick={() => navigate("/sales")}
                className="primary-btn shrink-0 whitespace-nowrap"
              >
                {isArabic ? "+ عملية بيع جديدة" : "+ New Sale"}
              </button>
            )}
          </div>
        }
      />

      <LegacyRecordsBanner user={user} branchId={branchId} />

      {isFreshWorkspace && (
        <section className="app-surface app-section border border-indigo-500/20" aria-labelledby="getting-started-heading">
          <div className="app-section-heading mb-3">
            <div>
              <h2 id="getting-started-heading" className="app-section-title">
                {isArabic ? "قائمة البداية السريعة" : "Getting Started"}
              </h2>
              <p className="app-section-description">
                {isArabic ? "ابدأ بتجهيز نشاطك التجاري في ثلاث خطوات بسيطة." : "Set up your workspace in three quick steps."}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              { step: 1, title: isArabic ? "أضف أول منتج" : "Add your first product", desc: isArabic ? "سجّل الأصناف والأسعار والباركود" : "Configure catalog items, prices & barcode", route: "/products", allowed: canCreateProduct },
              { step: 2, title: isArabic ? "أنشئ مخزنًا أو فرعًا" : "Review branches & warehouses", desc: isArabic ? "تأكد من جاهزية الفروع والمخازن" : "Verify active branch and storage setup", route: "/warehouses", allowed: canAccess(user?.role, "warehouses") },
              { step: 3, title: isArabic ? "سجّل أول عملية بيع" : "Record your first sale", desc: isArabic ? "ابدأ إصدار الفواتير ومتابعة الأرباح" : "Issue invoices and track daily profit", route: "/sales", allowed: canCreateSale }
            ].map((item) => (
              <button
                key={item.step}
                type="button"
                disabled={!item.allowed}
                onClick={() => navigate(item.route)}
                className="app-surface--subtle rounded-2xl p-4 text-start hover:border-indigo-500/40 transition disabled:opacity-60"
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-400 text-xs font-bold mb-2">
                  {item.step}
                </span>
                <div className="font-semibold text-sm">{item.title}</div>
                <div className="text-xs text-slate-400 mt-1">{item.desc}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="app-kpi-grid">
        {cards.map((card, index) => (
          <KpiTile
            key={card.title}
            title={card.title}
            value={summaryLoading ? "…" : card.value}
            sub={card.sub}
            icon={card.icon}
            tone={card.tone}
            sparkline={card.sparkline || null}
            index={index}
          />
        ))}
      </div>

      <section className="app-surface app-section" aria-labelledby="inventory-health-heading">
        <div className="app-section-heading">
          <div>
            <h2 id="inventory-health-heading" className="app-section-title">
              {isArabic ? "صحة المخزون" : "Inventory Health"}
            </h2>
            <p className="app-section-description">
              {isArabic
                ? "مؤشرات تشغيلية مبنية على رصيد المخزون وحركة البيع الفعلية"
                : "Operational signals based on on-hand stock and recorded sales"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {inventoryFilter !== "all" && (
              <button
                type="button"
                onClick={() => setInventoryFilter("all")}
                className="text-xs font-semibold text-indigo-400 hover:underline"
              >
                {isArabic ? "عرض الكل" : "Show all"}
              </button>
            )}
            <span className="text-xs text-slate-400">
              {inventoryHealth?.asOfDate || (isArabic ? "جارٍ التحميل" : "Loading")}
            </span>
          </div>
        </div>

        <div className="cb-health-grid">
          {[
            {
              key: "zeroStockProducts",
              status: "zero_stock",
              label: isArabic ? "نفد المخزون" : "Zero Stock",
              value: inventorySummary?.zeroStockProducts
            },
            {
              key: "lowStockProducts",
              status: "low_stock",
              label: isArabic ? "مخزون منخفض" : "Low Stock",
              value: inventorySummary?.lowStockProducts
            },
            {
              key: "overstockProducts",
              status: "overstock",
              label: isArabic ? "مخزون زائد" : "Overstock",
              value: inventorySummary?.overstockProducts
            },
            {
              key: "slowMovingProducts",
              status: "slow_moving",
              label: isArabic ? "بطيء الحركة" : "Slow Moving",
              value: inventorySummary?.slowMovingProducts
            }
          ].map((metric) => {
            const isSelected = inventoryFilter === metric.status;
            return (
              <button
                key={metric.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setInventoryFilter(isSelected ? "all" : metric.status)}
                className={isSelected ? "cb-health-btn is-active" : "cb-health-btn"}
              >
                <p className="text-xs text-slate-400">{metric.label}</p>
                <p className="mt-1 text-2xl font-bold app-number">
                  {metric.value === undefined ? "—" : metric.value.toLocaleString()}
                </p>
              </button>
            );
          })}
        </div>

        {inventoryHealthError ? (
          <div className="app-empty-state" role="alert">
            {isArabic ? "تعذر تحميل تحليل المخزون. حدّث الصفحة لإعادة المحاولة." : "Inventory analysis could not be loaded. Refresh the dashboard to retry."}
          </div>
        ) : filteredInventoryItems.length === 0 ? (
          <div className="app-empty-state">
            {summaryLoading
              ? (isArabic ? "جارٍ تحليل حركة المخزون..." : "Analyzing inventory movement…")
              : inventoryItems.length === 0
                ? (isArabic ? "لا توجد أصناف تحتاج إلى متابعة وفق القواعد الحالية." : "No products currently match the inventory attention rules.")
                : (isArabic ? "لا توجد أصناف مطابقة للتصفية المختارة." : "No products match the selected status filter.")}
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
                {filteredInventoryItems.slice(0, 10).map((item) => (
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


      <section className="app-surface app-section" aria-labelledby="collections-heading">
        <div className="app-section-heading">
          <div>
            <h2 id="collections-heading" className="app-section-title">
              {isArabic ? "ملخص التحصيل والأقساط" : "Collections & Installments"}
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
          <div className="app-empty-state">{summaryLoading ? (isArabic ? "جارٍ تحميل التحصيل…" : "Loading collections…") : (isArabic ? "لا يوجد ملخص تحصيل." : "No collections summary.")}</div>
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
                  <p className="text-xs text-slate-400">{isArabic ? "إجمالي المدفوع بالعقود" : "Paid recorded on reconciled contracts"}</p>
                  <p className="mt-1 font-bold app-number">{money(collections.balances.paidToDate)}</p>
                </div>
                <div className="rounded-xl border border-white/10 p-3">
                  <p className="text-xs text-slate-400">{isArabic ? "الرصيد المتبقي" : "Remaining reconciled balance"}</p>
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
                  : `${num(collections.contracts.inconsistent)} contract(s) have inconsistent recorded balances and are excluded from reconciled totals.`}
              </p>
            )}
            {num(collections.contracts.total) > 0 && (
              <div className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm">
                <p className="font-semibold">{isArabic ? "تواريخ الاستحقاق غير متاحة" : "Due-date schedule unavailable"}</p>
                <p className="mt-1 text-slate-400">
                  {isArabic
                    ? "النظام الحالي يحفظ رصيد العقد المجمع فقط، ولا يحفظ تواريخ استحقاق الأقساط أو سجل كل دفعة؛ لذلك لا يتم اختراع مبالغ مستحقة أو متأخرة."
                    : collections.schedule.reason + " Due and overdue amounts are intentionally not estimated."}
                </p>
              </div>
            )}
          </>
        )}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_0.9fr] gap-5">
        <section className="app-surface app-section">
          <div className="app-section-heading flex-wrap">
            <div>
              <h2 className="app-section-title">{isArabic ? "اتجاه المبيعات" : "Sales Trend"}</h2>
              <p className="app-section-description">{isArabic ? "الإيرادات اليومية خلال آخر 7 أيام" : "Daily revenue over the last seven days"}</p>
            </div>
            {activeTrendPoint && (
              <div className="cb-trend-tip" role="status" aria-live="polite">
                <span>{String(activeTrendPoint.day)}</span>
                <span>{money(num(activeTrendPoint.revenue))}</span>
              </div>
            )}
          </div>

          {trend.length === 0 ? (
            <div className="app-empty-state">
              {summaryLoading ? (isArabic ? "جارٍ تحميل المبيعات الأخيرة…" : "Loading recent sales…") : (isArabic ? "لا توجد مبيعات مسجلة خلال آخر 7 أيام." : "No sales recorded in the last seven days.")}
            </div>
          ) : (
            <div className="app-trend-chart" role="group" aria-label={isArabic ? "الإيرادات اليومية للمبيعات" : "Daily sales revenue"}>
              {trend.map((item) => {
                const dayKey = String(item.day);
                const value = num(item.revenue);
                const height = Math.max(4, (value / peakRevenue) * 100);
                const day = new Date(dayKey + "T12:00:00");
                const isActive = activeTrendPoint && String(activeTrendPoint.day) === dayKey;
                return (
                  <button
                    type="button"
                    key={dayKey}
                    className={isActive ? "cb-trend-col-btn is-active" : "cb-trend-col-btn"}
                    title={`${dayKey}: ${money(value)}`}
                    aria-label={`${dayKey}: ${money(value)}`}
                    aria-pressed={isActive}
                    onMouseEnter={() => setActiveTrendDay(dayKey)}
                    onFocus={() => setActiveTrendDay(dayKey)}
                    onClick={() => setActiveTrendDay(dayKey)}
                  >
                    <span className="app-list-secondary app-number">{value ? money(value) : "—"}</span>
                    <div className="app-trend-bar-track">
                      <div className="app-trend-bar" style={{ height: height + "%" }} />
                    </div>
                    <span className="app-trend-label">
                      {day.toLocaleDateString(isArabic ? "ar-EG" : undefined, { weekday: "short" })}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="app-surface app-section">
          <div className="app-section-heading">
            <div>
              <h2 className="app-section-title">{isArabic ? "تنبيهات المخزون المنخفض" : "Low Stock Attention"}</h2>
              <p className="app-section-description">{isArabic ? "منتجات تحتاج مراجعة الكمية" : "Products requiring a stock check"}</p>
            </div>
            <span className="text-sm font-bold text-amber-500">{metrics.lowStock}</span>
          </div>

          {visibleLowStock.length === 0 ? (
            <div className="app-empty-state">{isArabic ? "لا توجد منتجات منخفضة المخزون." : "No low-stock products found."}</div>
          ) : (
            <div>
              {visibleLowStock.map((item) => (
                <div className="app-list-row" key={item.id}>
                  <div className="min-w-0">
                    <p className="app-list-primary truncate">{item.name}</p>
                    <p className="app-list-secondary">{isArabic ? `الحد الأدنى: ${num(item.min_quantity)}` : `Minimum: ${num(item.min_quantity)}`}</p>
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
                <h2 className="app-section-title">{isArabic ? "أحدث المبيعات" : "Recent Sales"}</h2>
                <p className="app-section-description">{isArabic ? "آخر المعاملات المسجلة" : "Latest recorded transactions"}</p>
              </div>
            </div>
          </div>
          {recentSales.length === 0 ? (
            <div className="app-empty-state">{isArabic ? "لا توجد مبيعات للعرض بعد." : "No sales to display yet."}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="app-data-table min-w-[620px]">
                <thead>
                  <tr>
                    <th>{isArabic ? "المنتج" : "Product"}</th>
                    <th>{isArabic ? "العميل" : "Customer"}</th>
                    <th>{isArabic ? "الكمية" : "Qty"}</th>
                    <th>{isArabic ? "الإجمالي" : "Total"}</th>
                    <th>{isArabic ? "التاريخ" : "Date"}</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSales.map((item) => (
                    <tr key={item.id}>
                      <td className="font-semibold">{item.product_name || "—"}</td>
                      <td>{item.customer_name || (isArabic ? "نقدي" : "Cash")}</td>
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
              <h2 className="app-section-title">{isArabic ? "أفضل المنتجات" : "Top Products"}</h2>
              <p className="app-section-description">{isArabic ? "الأكثر مبيعًا حسب الوحدات" : "Ranked by units sold"}</p>
            </div>
          </div>

          {visibleTopProducts.length === 0 ? (
            <div className="app-empty-state">{isArabic ? "ستظهر بيانات المبيعات هنا." : "Sales data will appear here."}</div>
          ) : (
            <div>
              {visibleTopProducts.map((item, index) => (
                <div className="app-list-row" key={item.product_name || item.name || index}>
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-indigo-500/10 text-xs font-bold text-indigo-500">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="app-list-primary truncate">{item.product_name || item.name || (isArabic ? "غير معروف" : "Unknown")}</p>
                      <p className="app-list-secondary">{isArabic ? `${num(item.qty)} وحدة مباعة` : `${num(item.qty)} units sold`}</p>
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
