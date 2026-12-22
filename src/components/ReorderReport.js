import { useEffect, useState } from "react";
import { RefreshCw, Search, PackagePlus } from "lucide-react";
import api from "../api";
import { money } from "../utils/money";

function formatNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString() : "—";
}

export default function ReorderReport({ branchId }) {
  const isArabic = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    totalCandidates: 0,
    withSupplierHistory: 0,
    withoutSupplierHistory: 0,
    financialDetailsVisible: false
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api.get("/reports/reorder-report", {
      params: { q: debouncedQuery || undefined, page: 1, limit: 50 }
    }).then((response) => {
      if (!active) return;
      const payload = response?.data;
      if (!payload?.success || !Array.isArray(payload.data)) {
        throw new Error("Invalid reorder report response");
      }
      setItems(payload.data);
      setSummary({
        totalCandidates: Number(payload.summary?.totalCandidates || 0),
        withSupplierHistory: Number(payload.summary?.withSupplierHistory || 0),
        withoutSupplierHistory: Number(payload.summary?.withoutSupplierHistory || 0),
        financialDetailsVisible: Boolean(payload.summary?.financialDetailsVisible)
      });
    }).catch((loadError) => {
      if (!active) return;
      setItems([]);
      setError(
        loadError?.response?.data?.message
        || (isArabic ? "تعذر تحميل تقرير إعادة الطلب" : "Unable to load reorder report")
      );
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchId, debouncedQuery, reloadTick, isArabic]);

  const showCost = summary.financialDetailsVisible;

  return (
    <section className="app-table-surface app-section" aria-labelledby="reorder-report-heading">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 id="reorder-report-heading" className="font-semibold text-lg inline-flex items-center gap-2">
            <PackagePlus size={18} />
            {isArabic ? "تقرير إعادة الطلب" : "Reorder Report"}
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            {isArabic
              ? "المنتجات التي وصلت للحد الأدنى أو نفدت مع آخر مورد وآخر عملية شراء مسجلة في الفرع الحالي."
              : "Low- and zero-stock products with the latest supplier and purchase history recorded in this branch."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setReloadTick((tick) => tick + 1)}
          disabled={loading}
          className="no-print h-10 px-3 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-50 inline-flex items-center gap-2 text-sm"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          {isArabic ? "تحديث" : "Refresh"}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="no-print relative w-full sm:w-80">
          <Search size={16} className="absolute start-3 top-3.5 text-slate-400 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={isArabic ? "تصفية تقرير إعادة الطلب" : "Filter reorder report"}
            placeholder={isArabic ? "ابحث بالاسم أو الباركود أو التصنيف" : "Search by name, barcode, or category"}
            className="input w-full !ps-10"
          />
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-white/5 px-3 py-1.5 text-slate-200">
            {isArabic ? "الإجمالي:" : "Candidates:"} <strong>{summary.totalCandidates}</strong>
          </span>
          <span className="rounded-full bg-emerald-500/10 px-3 py-1.5 text-emerald-200">
            {isArabic ? "بسجل شراء:" : "With history:"} <strong>{summary.withSupplierHistory}</strong>
          </span>
          <span className="rounded-full bg-amber-500/10 px-3 py-1.5 text-amber-200">
            {isArabic ? "بدون سجل شراء:" : "No history:"} <strong>{summary.withoutSupplierHistory}</strong>
          </span>
        </div>
      </div>

      {error && (
        <p role="alert" className="mb-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-200">
          {error}
        </p>
      )}

      <div className="overflow-auto">
        <table className="app-data-table min-w-[780px] w-full">
          <thead className="border-b border-white/10">
            <tr>
              <th className="p-3 text-start">{isArabic ? "المنتج" : "Product"}</th>
              <th className="p-3 text-start">{isArabic ? "المتاح" : "On hand"}</th>
              <th className="p-3 text-start">{isArabic ? "الحد الأدنى" : "Min"}</th>
              <th className="p-3 text-start">{isArabic ? "العجز" : "Shortfall"}</th>
              <th className="p-3 text-start">{isArabic ? "آخر مورد" : "Last supplier"}</th>
              <th className="p-3 text-start">{isArabic ? "آخر تاريخ شراء" : "Last purchase date"}</th>
              {showCost && <th className="p-3 text-start">{isArabic ? "آخر سعر شراء" : "Last cost"}</th>}
              {showCost && <th className="p-3 text-start">{isArabic ? "التكلفة التقديرية" : "Est. cost"}</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={showCost ? 8 : 6} className="py-8 text-center text-slate-400">
                  {isArabic ? "جارٍ تحميل تقرير إعادة الطلب..." : "Loading reorder report..."}
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={showCost ? 8 : 6} className="py-8 text-center text-slate-400">
                  {isArabic ? "لا توجد منتجات مطابقة بحاجة لإعادة طلب." : "No matching products need reordering."}
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="border-t border-white/5">
                  <td className="p-3">
                    <div className="font-medium">{item.name}</div>
                    {item.barcode && <div className="text-xs text-slate-400">{item.barcode}</div>}
                  </td>
                  <td className={`p-3 font-semibold ${item.quantity <= 0 ? "text-red-300" : "text-amber-200"}`}>
                    {formatNumber(item.quantity)}
                  </td>
                  <td className="p-3">{formatNumber(item.minQuantity)}</td>
                  <td className="p-3">{formatNumber(item.shortfall)}</td>
                  <td className="p-3">
                    {item.lastSupplierName || (
                      <span className="text-slate-400 text-xs">
                        {isArabic ? "لا يوجد سجل شراء" : "No purchase history"}
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-sm">{item.lastPurchaseDate || "—"}</td>
                  {showCost && (
                    <td className="p-3 text-sm">
                      {item.lastPurchasePrice !== null && item.lastPurchasePrice !== undefined
                        ? money(item.lastPurchasePrice)
                        : "—"}
                    </td>
                  )}
                  {showCost && (
                    <td className="p-3 text-sm">
                      {item.estimatedReorderCost !== null && item.estimatedReorderCost !== undefined
                        ? money(item.estimatedReorderCost)
                        : "—"}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
