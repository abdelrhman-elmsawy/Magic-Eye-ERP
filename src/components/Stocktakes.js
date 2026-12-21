import { useEffect, useRef, useState } from "react";
import { ClipboardList, Plus, Search, X, ChevronLeft } from "lucide-react";
import useAccessibleDialog from "../hooks/useAccessibleDialog";
import { getProducts } from "../services/productService";
import {
  createStocktake,
  getStocktake,
  getStocktakes,
  recordStocktakeCount
} from "../services/stocktakeService";

function quantity(value) {
  const number = Number(value);
  return Number.isFinite(number) ? String(number) : "—";
}

export default function Stocktakes({ branchId }) {
  const isArabic = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  const [open, setOpen] = useState(false);
  const { dialogRef, titleId } = useAccessibleDialog(open, closeDialog);
  const [sessions, setSessions] = useState([]);
  const [session, setSession] = useState(null);
  const [lines, setLines] = useState([]);
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState([]);
  const [counts, setCounts] = useState({});
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(false);
  const [savingProductId, setSavingProductId] = useState(null);
  const [error, setError] = useState("");
  const requestVersion = useRef(0);

  function closeDialog() {
    requestVersion.current += 1;
    setOpen(false);
    setSession(null);
    setLines([]);
    setQuery("");
    setProducts([]);
    setCounts({});
    setNotes({});
    setError("");
  }

  async function refreshSessions() {
    const result = await getStocktakes();
    setSessions(Array.isArray(result) ? result : []);
  }

  async function loadSession(id) {
    const version = ++requestVersion.current;
    setLoading(true);
    setError("");
    try {
      const result = await getStocktake(id);
      if (version === requestVersion.current) {
        setSession(result?.stocktake || null);
        setLines(Array.isArray(result?.lines) ? result.lines : []);
      }
    } catch (loadError) {
      if (version === requestVersion.current) {
        setError(loadError.message || (isArabic ? "تعذر تحميل الجرد" : "Failed to load stocktake"));
      }
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (!open) return undefined;
    const version = ++requestVersion.current;
    let active = true;
    setSession(null);
    setLines([]);
    setQuery("");
    setProducts([]);
    setError("");
    setLoading(true);
    getStocktakes()
      .then((result) => {
        if (active) setSessions(Array.isArray(result) ? result : []);
      })
      .catch((loadError) => {
        if (active && version === requestVersion.current) {
          setError(loadError.message || (isArabic ? "تعذر تحميل الجرد" : "Failed to load stocktakes"));
        }
      })
      .finally(() => {
        if (active && version === requestVersion.current) setLoading(false);
      });
    return () => {
      active = false;
      if (version === requestVersion.current) requestVersion.current += 1;
    };
  }, [open, branchId, isArabic]);

  useEffect(() => {
    if (!open || !session || !query.trim()) {
      setProducts([]);
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      getProducts({ q: query.trim(), limit: 100 })
        .then((result) => {
          if (active) setProducts(Array.isArray(result) ? result : []);
        })
        .catch((loadError) => {
          if (active) setError(loadError.message || (isArabic ? "تعذر البحث عن المنتجات" : "Product search failed"));
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, session, query, isArabic]);

  async function startStocktake() {
    setLoading(true);
    setError("");
    try {
      const created = await createStocktake();
      await refreshSessions();
      await loadSession(created.id);
    } catch (createError) {
      setError(createError.message || (isArabic ? "تعذر بدء الجرد" : "Failed to start stocktake"));
    } finally {
      setLoading(false);
    }
  }

  async function saveCount(product) {
    const raw = counts[product.id];
    if (raw === undefined || String(raw).trim() === "") return;
    const countedQuantity = Number(raw);
    if (!Number.isFinite(countedQuantity) || countedQuantity < 0 || countedQuantity > 999999) {
      setError(isArabic ? "أدخل كمية من صفر إلى 999999" : "Enter a quantity from 0 to 999999");
      return;
    }
    setSavingProductId(product.id);
    setError("");
    try {
      await recordStocktakeCount(session.id, product.id, countedQuantity, notes[product.id] || "");
      await loadSession(session.id);
      setQuery("");
    } catch (saveError) {
      setError(saveError.message || (isArabic ? "تعذر حفظ العد" : "Failed to save count"));
    } finally {
      setSavingProductId(null);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-11 px-4 rounded-2xl bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 inline-flex items-center gap-2"
      >
        <ClipboardList size={17} />
        {isArabic ? "الجرد الفعلي" : "Physical stocktake"}
      </button>

      {open && (
        <div className="app-dialog-backdrop fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-5">
          <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="app-dialog-panel w-full max-w-5xl rounded-3xl border border-white/10 bg-slate-900 p-4 sm:p-6 max-h-[94vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 id={titleId} className="text-xl font-bold">{isArabic ? "جلسات الجرد الفعلي" : "Physical stocktakes"}</h2>
                <p className="text-sm text-slate-400 mt-1">
                  {isArabic
                    ? "يسجل الجرد الكميات والفروقات للمراجعة فقط. لا يغيّر رصيد المخزون."
                    : "Capture counts and review variances only. This workflow does not change stock."}
                </p>
              </div>
              <button type="button" onClick={closeDialog} aria-label={isArabic ? "إغلاق الجرد" : "Close stocktakes"} className="p-2 rounded-xl bg-white/5"><X size={18} /></button>
            </div>

            {error && <p role="alert" className="mb-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}

            {!session ? (
              <>
                <button type="button" disabled={loading} onClick={startStocktake} className="mb-4 h-11 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 inline-flex items-center gap-2">
                  <Plus size={17} /> {isArabic ? "بدء جلسة جرد" : "Start a count session"}
                </button>
                {loading ? (
                  <p className="py-6 text-center text-slate-400">{isArabic ? "جارٍ التحميل..." : "Loading..."}</p>
                ) : sessions.length === 0 ? (
                  <p className="py-6 text-center text-slate-400">{isArabic ? "لا توجد جلسات جرد بعد." : "No stocktake sessions yet."}</p>
                ) : (
                  <div className="grid gap-2">
                    {sessions.map((item) => (
                      <button key={item.id} type="button" onClick={() => loadSession(item.id)} className="w-full text-left rounded-xl border border-white/10 p-3 hover:bg-white/5">
                        <span className="font-semibold">{isArabic ? "جلسة" : "Session"} #{item.id}</span>
                        <span className="block text-sm text-slate-400">{item.created_at} · {item.line_count} {isArabic ? "منتج تم عده" : "products counted"}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3 mb-4">
                  <button type="button" onClick={() => { setSession(null); setLines([]); setQuery(""); setError(""); }} className="px-3 py-2 rounded-xl bg-white/5 inline-flex items-center gap-1">
                    <ChevronLeft size={16} /> {isArabic ? "كل الجلسات" : "All sessions"}
                  </button>
                  <h3 className="font-semibold">{isArabic ? "جلسة" : "Session"} #{session.id}</h3>
                  <span className="text-sm text-slate-400">{session.created_at}</span>
                </div>

                <label className="block text-sm font-medium mb-2" htmlFor="stocktake-product-search">
                  {isArabic ? "ابحث بالاسم أو الباركود" : "Search by product name or barcode"}
                </label>
                <div className="relative mb-3">
                  <Search size={17} className="absolute left-3 top-3 text-slate-400" />
                  <input id="stocktake-product-search" value={query} onChange={(event) => setQuery(event.target.value)} className="input w-full pl-10" placeholder={isArabic ? "اكتب اسم المنتج أو الباركود" : "Type a product name or barcode"} />
                </div>
                {products.length > 0 && (
                  <div className="grid gap-2 mb-4">
                    {products.map((product) => (
                      <div key={product.id} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_130px_180px_auto] items-center rounded-xl border border-white/10 p-3">
                        <div>
                          <p className="font-medium">{product.name}</p>
                          <p className="text-xs text-slate-400">{product.barcode || "—"}</p>
                        </div>
                        <label className="text-xs text-slate-400">
                          {isArabic ? "الكمية المعدودة" : "Counted quantity"}
                          <input type="number" min="0" max="999999" step="any" inputMode="decimal" aria-label={`${isArabic ? "الكمية المعدودة" : "Counted quantity"}: ${product.name}`} value={counts[product.id] ?? ""} onChange={(event) => setCounts((current) => ({ ...current, [product.id]: event.target.value }))} className="input mt-1 w-full" />
                        </label>
                        <label className="text-xs text-slate-400">
                          {isArabic ? "ملاحظة (اختيارية)" : "Note (optional)"}
                          <input maxLength={500} aria-label={`${isArabic ? "ملاحظة" : "Note"}: ${product.name}`} value={notes[product.id] || ""} onChange={(event) => setNotes((current) => ({ ...current, [product.id]: event.target.value }))} className="input mt-1 w-full" />
                        </label>
                        <button type="button" disabled={savingProductId === product.id} onClick={() => saveCount(product)} className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50">
                          {savingProductId === product.id ? (isArabic ? "جارٍ الحفظ..." : "Saving...") : (isArabic ? "حفظ العد" : "Save count")}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-xl border border-sky-400/20 bg-sky-400/5 p-3 text-sm text-sky-100 mb-3">
                  {isArabic
                    ? "الرصيد الدفتري المتوقع يحتسب حركات المخزون المسجلة بعد كل عملية عد. مراجعة الفروقات لا ترحّل أي تعديل."
                    : "Expected book quantity includes ledger movements recorded after each count. Reviewing variances does not post adjustments."}
                </div>
                {loading ? (
                  <p className="py-5 text-center text-slate-400">{isArabic ? "جارٍ تحميل الفروقات..." : "Loading variances..."}</p>
                ) : lines.length === 0 ? (
                  <p className="py-5 text-center text-slate-400">{isArabic ? "ابحث عن منتج وسجل أول كمية معدودة." : "Search for a product and record its first count."}</p>
                ) : (
                  <div className="overflow-auto">
                    <table className="app-data-table min-w-[700px] w-full">
                      <thead><tr>
                        <th className="p-3">{isArabic ? "المنتج" : "Product"}</th>
                        <th className="p-3">{isArabic ? "المعدود" : "Counted"}</th>
                        <th className="p-3">{isArabic ? "الرصيد المتوقع الآن" : "Expected book now"}</th>
                        <th className="p-3">{isArabic ? "الفرق" : "Variance"}</th>
                        <th className="p-3">{isArabic ? "آخر عد" : "Last count"}</th>
                      </tr></thead>
                      <tbody>{lines.map((line) => (
                        <tr key={line.product_id} className="border-t border-white/5">
                          <td className="p-3">{line.product_name}</td>
                          <td className="p-3">{quantity(line.counted_quantity)}</td>
                          <td className="p-3">{quantity(line.book_quantity_now)}</td>
                          <td className={`p-3 font-semibold ${Number(line.variance) < 0 ? "text-red-300" : Number(line.variance) > 0 ? "text-amber-200" : "text-emerald-300"}`}>
                            {Number(line.variance) > 0 ? "+" : ""}{quantity(line.variance)}
                          </td>
                          <td className="p-3 text-sm">{line.counted_at}{Number(line.count_attempts) > 1 ? ` · ${line.count_attempts} ${isArabic ? "مرات عد" : "counts"}` : ""}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
