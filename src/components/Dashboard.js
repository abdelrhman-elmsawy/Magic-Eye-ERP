import { useEffect, useMemo, useState } from "react";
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
  user
}) {
  const [summary, setSummary] = useState(null);
  const [trend, setTrend] = useState([]);
  const [topProducts, setTopProducts] = useState(null);
  const [lowStock, setLowStock] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboardData() {
      const results = await Promise.allSettled([
        api.get("/reports/stats", { signal: controller.signal }),
        api.get("/reports/chart", { signal: controller.signal }),
        api.get("/reports/top-products", { signal: controller.signal }),
        api.get("/reports/low-stock", { signal: controller.signal })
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

      setSummaryLoading(false);
    }

    loadDashboardData();

    return () => controller.abort();
  }, []);

  const canViewProfit = [
    "admin",
    "owner",
    "superadmin",
    "manager"
  ].includes(String(user?.role || "").trim().toLowerCase());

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
      const current = totals.get(name) || { product_name: name, qty: 0, revenue: 0 };
      current.qty += num(item.quantity);
      current.revenue += num(item.total);
      totals.set(name, current);
    });
    return [...totals.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);
  }, [sales]);

  const visibleTopProducts = (topProducts || fallbackTopProducts).slice(0, 5);
  const visibleLowStock = (lowStock || products
    .filter((item) => num(item.quantity) <= num(item.min_quantity ?? 3))
    .sort((a, b) => num(a.quantity) - num(b.quantity))
  ).slice(0, 6);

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
                  <span className="app-number text-sm">{money(item.revenue)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
