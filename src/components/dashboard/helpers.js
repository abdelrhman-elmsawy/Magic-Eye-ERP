import { num } from "../../utils/numbers";

export function unwrapList(result) {
  if (result.status !== "fulfilled") return null;
  const payload = result.value?.data;
  return Array.isArray(payload?.data) ? payload.data : null;
}

export function computeFallbackStats({ sales = [], products = [], purchases = [], installments = [], now }) {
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
}

export function mergeDashboardMetrics(summary, fallbackStats) {
  return {
    todayRevenue: num(summary?.todayRevenue ?? fallbackStats.todayRevenue),
    monthRevenue: num(summary?.monthRevenue ?? fallbackStats.monthRevenue),
    todayProfit: num(summary?.todayProfit ?? fallbackStats.todayProfit),
    products: num(summary?.products ?? fallbackStats.products),
    stock: num(summary?.stock ?? fallbackStats.stock),
    activeInstallments: num(summary?.activeInstallments ?? fallbackStats.activeInstallments),
    lowStock: num(summary?.lowStock ?? fallbackStats.lowStock),
    purchases: num(summary?.purchases ?? fallbackStats.purchases)
  };
}
