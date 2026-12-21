import { useEffect, useRef, useState } from "react";
import { ClipboardList, Plus, Search, ScanBarcode, CheckCircle2, X, ChevronLeft } from "lucide-react";
import useAccessibleDialog from "../hooks/useAccessibleDialog";
import { getProducts } from "../services/productService";
import { isAdmin } from "../utils/permissions";
import {
  approveStocktake,
  createStocktake,
  getStocktake,
  getStocktakes,
  recordStocktakeCount,
  scanStocktakeBarcode
} from "../services/stocktakeService";

function quantity(value) {
  const number = Number(value);
  return Number.isFinite(number) ? String(number) : "—";
}

function hasVarianceLine(lines) {
  return lines.some((line) => Math.abs(Number(line?.variance || 0)) >= 0.000001);
}

export default function Stocktakes({ branchId, user = null, onApproved = null }) {
  const isArabic = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  const canApprove = isAdmin(user?.role);
  const [open, setOpen] = useState(false);
  const { dialogRef, titleId } = useAccessibleDialog(open, closeDialog);
  const [sessions, setSessions] = useState([]);
  const [session, setSession] = useState(null);
  const [approval, setApproval] = useState(null);
  const [lines, setLines] = useState([]);
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState([]);
  const [counts, setCounts] = useState({});
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(false);
  const [savingProductId, setSavingProductId] = useState(null);
  const [error, setError] = useState("");
  const [barcode, setBarcode] = useState("");
  const [scanMode, setScanMode] = useState("increment");
  const [scanQuantity, setScanQuantity] = useState("1");
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState("");
  const [approvalReason, setApprovalReason] = useState("");
  const [approving, setApproving] = useState(false);
  const [approvalStatus, setApprovalStatus] = useState("");
  const requestVersion = useRef(0);
  const scanInputRef = useRef(null);
  const scanLockRef = useRef(false);

  const isSessionApproved = session?.status === "approved" || Boolean(approval);
  const needsVarianceReason = hasVarianceLine(lines);

  function closeDialog() {
    requestVersion.current += 1;
    scanLockRef.current = false;
    setOpen(false);
    setSession(null);
    setApproval(null);
    setLines([]);
    setQuery("");
    setProducts([]);
    setCounts({});
    setNotes({});
    setBarcode("");
    setScanQuantity("1");
    setScanMode("increment");
    setScanning(false);
    setScanStatus("");
    setApprovalReason("");
    setApproving(false);
    setApprovalStatus("");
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
        setApproval(result?.approval || null);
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
    setApproval(null);
    setLines([]);
    setQuery("");
    setProducts([]);
    setApprovalReason("");
    setApprovalStatus("");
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
    if (!open || !session || isSessionApproved || !query.trim()) {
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
  }, [open, session, isSessionApproved, query, isArabic]);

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
    if (isSessionApproved) return;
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

  async function handleBarcodeScan(event) {
    event.preventDefault();
    if (!session || isSessionApproved || scanLockRef.current) return;
    const code = barcode.trim();
    if (!code) return;
    const parsedQty = Number(scanQuantity);
    if (!Number.isFinite(parsedQty) || parsedQty > 999999 || (scanMode === "increment" ? parsedQty <= 0 : parsedQty < 0)) {
      setError(
        scanMode === "increment"
          ? (isArabic ? "أدخل كمية إضافة أكبر من صفر حتى 999999" : "Enter a scan quantity greater than 0 up to 999999")
          : (isArabic ? "أدخل كمية من صفر إلى 999999" : "Enter a quantity from 0 to 999999")
      );
      return;
    }
    scanLockRef.current = true;
    setScanning(true);
    setError("");
    try {
      const result = await scanStocktakeBarcode(session.id, {
        barcode: code,
        quantity: parsedQty,
        mode: scanMode
      });
      setBarcode("");
      setScanStatus(
        isArabic
          ? `تم تسجيل ${result.productName} (${result.barcode || code}): الكمية المعدودة ${quantity(result.countedQuantity)} (محاولة #${result.countAttempts}).`
          : `Recorded ${result.productName} (${result.barcode || code}): counted ${quantity(result.countedQuantity)} (attempt #${result.countAttempts}).`
      );
      await loadSession(session.id);
    } catch (scanError) {
      setError(scanError.message || (isArabic ? "تعذر تسجيل الباركود" : "Failed to record barcode scan"));
    } finally {
      scanLockRef.current = false;
      setScanning(false);
      scanInputRef.current?.focus();
    }
  }

  async function handleApprove(event) {
    event.preventDefault();
    if (!session || !canApprove || isSessionApproved || approving) return;
    const reason = approvalReason.trim();
    if (needsVarianceReason && !reason) {
      setError(
        isArabic
          ? "يجب إدخال سبب واضح عند اعتماد فروقات الجرد."
          : "A reason is required when approving stocktake variances."
      );
      return;
    }
    setApproving(true);
    setError("");
    setApprovalStatus("");
    try {
      const result = await approveStocktake(session.id, { reason });
      setApprovalReason("");
      setApprovalStatus(
        isArabic
          ? `تم اعتماد وإغلاق الجلسة #${session.id} وترحيل ${result.adjustedLineCount} حركة تعديل.`
          : `Approved and closed session #${session.id} (${result.adjustedLineCount} variance adjustments posted).`
      );
      await refreshSessions();
      await loadSession(session.id);
      if (typeof onApproved === "function") onApproved(result);
    } catch (approveError) {
      setError(approveError.message || (isArabic ? "تعذر اعتماد الجلسة" : "Failed to approve stocktake"));
    } finally {
      setApproving(false);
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
                    ? "تسجيل العدّ ومراجعة الفروقات لا يغيّر رصيد المخزون حتى يعتمد المالك أو المدير العام أو الأدمن الجلسة."
                    : "Capturing counts and reviewing variances does not change stock until an owner, superadmin, or admin approves the session."}
                </p>
              </div>
              <button type="button" onClick={closeDialog} aria-label={isArabic ? "إغلاق الجرد" : "Close stocktakes"} className="p-2 rounded-xl bg-white/5"><X size={18} /></button>
            </div>

            {error && <p role="alert" className="mb-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
            {approvalStatus && <p role="status" aria-live="polite" className="mb-3 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-200">{approvalStatus}</p>}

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
                    {sessions.map((item) => {
                      const closed = item.status === "approved";
                      return (
                        <button key={item.id} type="button" onClick={() => loadSession(item.id)} className="w-full text-start rounded-xl border border-white/10 p-3 hover:bg-white/5 flex items-center justify-between gap-3">
                          <div>
                            <span className="font-semibold">{isArabic ? "جلسة" : "Session"} #{item.id}</span>
                            <span className="block text-sm text-slate-400">{item.created_at} · {item.line_count} {isArabic ? "منتج تم عده" : "products counted"}</span>
                          </div>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${closed ? "bg-emerald-500/15 text-emerald-200" : "bg-amber-500/15 text-amber-200"}`}>
                            {closed ? (isArabic ? "معتمدة ومغلقة" : "Approved") : (isArabic ? "قيد الجرد" : "Counting")}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3 mb-4">
                  <button type="button" onClick={() => { setSession(null); setApproval(null); setLines([]); setQuery(""); setBarcode(""); setScanStatus(""); setApprovalReason(""); setApprovalStatus(""); setError(""); }} className="px-3 py-2 rounded-xl bg-white/5 inline-flex items-center gap-1">
                    <ChevronLeft size={16} /> {isArabic ? "كل الجلسات" : "All sessions"}
                  </button>
                  <h3 className="font-semibold">{isArabic ? "جلسة" : "Session"} #{session.id}</h3>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${isSessionApproved ? "bg-emerald-500/15 text-emerald-200" : "bg-amber-500/15 text-amber-200"}`}>
                    {isSessionApproved ? (isArabic ? "معتمدة ومغلقة" : "Approved") : (isArabic ? "قيد الجرد" : "Counting")}
                  </span>
                  <span className="text-sm text-slate-400">{session.created_at}</span>
                </div>

                {isSessionApproved && approval && (
                  <div className="mb-4 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-3 text-sm text-emerald-100 flex items-start gap-2">
                    <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        {isArabic
                          ? `تم الاعتماد بواسطة ${approval.approved_by_name || "مسؤول"} في ${approval.approved_at}`
                          : `Approved by ${approval.approved_by_name || "admin"} at ${approval.approved_at}`}
                      </p>
                      <p className="text-emerald-200/90 mt-0.5">
                        {isArabic
                          ? `تم ترحيل ${approval.adjusted_line_count} من أصل ${approval.line_count} صنف إلى سجل حركات المخزون.`
                          : `${approval.adjusted_line_count} of ${approval.line_count} counted items posted as stocktake adjustments.`}
                        {approval.reason ? ` · ${isArabic ? "السبب" : "Reason"}: ${approval.reason}` : ""}
                      </p>
                    </div>
                  </div>
                )}

                {!isSessionApproved && (
                  <>
                    <form onSubmit={handleBarcodeScan} className="mb-4 rounded-2xl border border-indigo-400/20 bg-indigo-500/5 p-3">
                      <label className="block text-sm font-medium mb-2" htmlFor="stocktake-barcode-input">
                        {isArabic ? "مسح الباركود (قارئ سلكي أو لاسلكي)" : "Scan barcode (keyboard-wedge scanner)"}
                      </label>
                      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px_110px_auto] items-center">
                        <div className="relative">
                          <ScanBarcode size={17} className="absolute start-3 top-3 text-indigo-300" />
                          <input
                            ref={scanInputRef}
                            id="stocktake-barcode-input"
                            value={barcode}
                            onChange={(event) => setBarcode(event.target.value)}
                            autoComplete="off"
                            className="input w-full ps-10"
                            placeholder={isArabic ? "امسح الباركود ثم Enter" : "Scan barcode and press Enter"}
                          />
                        </div>
                        <select
                          aria-label={isArabic ? "وضع المسح" : "Scan mode"}
                          value={scanMode}
                          onChange={(event) => setScanMode(event.target.value)}
                          className="input w-full"
                        >
                          <option value="increment">{isArabic ? "إضافة للعدد" : "Add to count"}</option>
                          <option value="set">{isArabic ? "تحديد كمية" : "Set exact count"}</option>
                        </select>
                        <input
                          id="stocktake-scan-qty"
                          type="number"
                          min="0"
                          max="999999"
                          step="any"
                          inputMode="decimal"
                          aria-label={isArabic ? "كمية المسح" : "Scan quantity"}
                          value={scanQuantity}
                          onChange={(event) => setScanQuantity(event.target.value)}
                          className="input w-full"
                        />
                        <button
                          type="submit"
                          data-stocktake-scan-submit="true"
                          disabled={scanning || !barcode.trim()}
                          className="h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 whitespace-nowrap"
                        >
                          {scanning ? (isArabic ? "جارٍ المسح..." : "Scanning...") : (isArabic ? "تسجيل المسح" : "Record scan")}
                        </button>
                      </div>
                      {scanStatus && (
                        <p role="status" aria-live="polite" className="mt-2 text-xs text-emerald-200">{scanStatus}</p>
                      )}
                    </form>

                    <label className="block text-sm font-medium mb-2" htmlFor="stocktake-product-search">
                      {isArabic ? "ابحث بالاسم أو الباركود" : "Search by product name or barcode"}
                    </label>
                    <div className="relative mb-3">
                      <Search size={17} className="absolute start-3 top-3 text-slate-400" />
                      <input id="stocktake-product-search" value={query} onChange={(event) => setQuery(event.target.value)} className="input w-full ps-10" placeholder={isArabic ? "اكتب اسم المنتج أو الباركود" : "Type a product name or barcode"} />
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
                  </>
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
                        <th className="p-3 text-start">{isArabic ? "المنتج" : "Product"}</th>
                        <th className="p-3 text-start">{isArabic ? "المعدود" : "Counted"}</th>
                        <th className="p-3 text-start">{isArabic ? "الرصيد المتوقع الآن" : "Expected book now"}</th>
                        <th className="p-3 text-start">{isArabic ? "الفرق" : "Variance"}</th>
                        <th className="p-3 text-start">{isArabic ? "آخر عد" : "Last count"}</th>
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

                {!isSessionApproved && canApprove && lines.length > 0 && (
                  <form onSubmit={handleApprove} className="mt-4 rounded-2xl border border-amber-400/20 bg-amber-500/5 p-3">
                    <label className="block text-sm font-medium mb-2" htmlFor="stocktake-approval-reason">
                      {isArabic
                        ? (needsVarianceReason ? "سبب تعديل فروقات الجرد (إجباري)" : "ملاحظة الاعتماد (اختيارية)")
                        : (needsVarianceReason ? "Reason for stocktake variances (required)" : "Approval note (optional)")}
                    </label>
                    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] items-center">
                      <input
                        id="stocktake-approval-reason"
                        maxLength={500}
                        value={approvalReason}
                        onChange={(event) => setApprovalReason(event.target.value)}
                        placeholder={isArabic ? "مثال: عجز تالف أو فرق جرد فعلي" : "e.g., Damaged units or physical count discrepancy"}
                        className="input w-full"
                      />
                      <button
                        type="submit"
                        disabled={approving}
                        className="h-10 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium"
                      >
                        <CheckCircle2 size={16} />
                        {approving
                          ? (isArabic ? "جارٍ الاعتماد..." : "Approving...")
                          : (isArabic ? "اعتماد وإغلاق الجلسة" : "Approve & close session")}
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
