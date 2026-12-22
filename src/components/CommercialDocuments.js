import { useCallback, useEffect, useMemo, useState } from "react";
import { FileText, Plus, RefreshCw, CheckCircle2, ArrowRightLeft, XCircle, Trash2 } from "lucide-react";

import api from "../api";
import { useToast } from "../context/ToastContext";
import { money } from "../utils/money";
import PageHeader from "./ui/PageHeader";

const DOC_TYPES = [
  { value: "sale_quote", ar: "عرض سعر بيع", en: "Sale Quote" },
  { value: "sale_order", ar: "أمر بيع", en: "Sale Order" },
  { value: "sale_invoice", ar: "فاتورة بيع", en: "Sale Invoice" },
  { value: "sale_return", ar: "مرتجع بيع", en: "Sale Return" },
  { value: "purchase_order", ar: "أمر شراء", en: "Purchase Order" },
  { value: "purchase_invoice", ar: "فاتورة شراء", en: "Purchase Invoice" },
  { value: "purchase_return", ar: "مرتجع شراء", en: "Purchase Return" }
];

const CONVERTIBLE = new Set(["sale_quote", "sale_order", "purchase_order"]);

function emptyLine() {
  return { product_id: "", description: "", quantity: "1", unit_price: "", discount: "0", tax: "0" };
}

export default function CommercialDocuments({ products = [], language = "ar", branchId = null }) {
  const isArabic = language === "ar" || (typeof document !== "undefined" && document.documentElement.dir === "rtl");
  const { showToast } = useToast();

  const [docs, setDocs] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [typeFilter, setTypeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    doc_type: "sale_quote",
    warehouse_id: "",
    party_name: "",
    doc_date: new Date().toISOString().slice(0, 10),
    notes: "",
    lines: [emptyLine()]
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [docsRes, whRes] = await Promise.all([
        api.get("/documents", { params: typeFilter ? { doc_type: typeFilter } : {} }),
        api.get("/warehouses").catch(() => ({ data: { data: [] } }))
      ]);
      setDocs(Array.isArray(docsRes?.data?.data) ? docsRes.data.data : []);
      setWarehouses(Array.isArray(whRes?.data?.data) ? whRes.data.data : []);
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تحميل المستندات التجارية" : "Failed to load documents"), "error");
    } finally {
      setLoading(false);
    }
  }, [isArabic, showToast, typeFilter]);

  useEffect(() => {
    loadData();
  }, [branchId, loadData]);

  const computedTotal = useMemo(() => {
    return form.lines.reduce((sum, l) => {
      const qty = Number(l.quantity || 0);
      const price = Number(l.unit_price || 0);
      const disc = Number(l.discount || 0);
      const tax = Number(l.tax || 0);
      return sum + Math.max(0, qty * price - disc + tax);
    }, 0);
  }, [form.lines]);

  async function handleCreate(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const lines = form.lines.map((l) => ({
        product_id: l.product_id ? Number(l.product_id) : null,
        description: l.description,
        quantity: Number(l.quantity),
        unit_price_cents: Math.round(Number(l.unit_price || 0) * 100),
        discount_cents: Math.round(Number(l.discount || 0) * 100),
        tax_cents: Math.round(Number(l.tax || 0) * 100)
      }));
      await api.post("/documents", {
        doc_type: form.doc_type,
        warehouse_id: form.warehouse_id ? Number(form.warehouse_id) : null,
        party_name: form.party_name,
        doc_date: form.doc_date,
        notes: form.notes,
        lines
      });
      setForm({
        doc_type: form.doc_type,
        warehouse_id: "",
        party_name: "",
        doc_date: new Date().toISOString().slice(0, 10),
        notes: "",
        lines: [emptyLine()]
      });
      showToast?.(isArabic ? "تم إنشاء المستند التجاري بنجاح" : "Document created", "success");
      await loadData();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر إنشاء المستند" : "Failed to create document"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleAction(id, action) {
    setBusy(true);
    try {
      await api.post(`/documents/${id}/${action}`);
      const msgs = {
        post: isArabic ? "تم ترحيل المستند" : "Document posted",
        convert: isArabic ? "تم تحويل المستند إلى المرحلة التالية" : "Document converted",
        cancel: isArabic ? "تم إلغاء المستند" : "Document cancelled"
      };
      showToast?.(msgs[action] || "Done", "success");
      await loadData();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تنفيذ الإجراء" : "Action failed"), "error");
    } finally {
      setBusy(false);
    }
  }

  const labelForType = (t) => {
    const found = DOC_TYPES.find((d) => d.value === t);
    return found ? (isArabic ? found.ar : found.en) : t;
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={isArabic ? "المستندات التجارية" : "Commercial Documents"}
        description={
          isArabic
            ? "عروض الأسعار، أوامر البيع والشراء، الفواتير متعددة البنود، المرتجعات والتحويل بين المستندات"
            : "Quotes, orders, multi-line invoices, returns, and traceable document conversion"
        }
        actions={
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 text-xs font-semibold hover:bg-white/10"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            {isArabic ? "تحديث" : "Refresh"}
          </button>
        }
      />

      <form onSubmit={handleCreate} className="app-surface app-section space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="app-section-title flex items-center gap-2">
            <FileText size={16} aria-hidden="true" />
            {isArabic ? "إنشاء مستند جديد" : "New commercial document"}
          </h2>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold app-number">
            {isArabic ? `الإجمالي: ${money(computedTotal)}` : `Total: ${money(computedTotal)}`}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select value={form.doc_type} onChange={(e) => setForm((s) => ({ ...s, doc_type: e.target.value }))} className="app-input">
            {DOC_TYPES.map((d) => <option key={d.value} value={d.value}>{isArabic ? d.ar : d.en}</option>)}
          </select>
          <input placeholder={isArabic ? "اسم العميل / المورد" : "Customer / Supplier"} value={form.party_name} onChange={(e) => setForm((s) => ({ ...s, party_name: e.target.value }))} className="app-input" />
          <input type="date" value={form.doc_date} onChange={(e) => setForm((s) => ({ ...s, doc_date: e.target.value }))} className="app-input" />
          <select value={form.warehouse_id} onChange={(e) => setForm((s) => ({ ...s, warehouse_id: e.target.value }))} className="app-input">
            <option value="">{isArabic ? "المخزن (اختياري)" : "Warehouse (optional)"}</option>
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {isArabic ? w.name_ar : w.name_en}</option>)}
          </select>
        </div>

        <div className="space-y-2">
          {form.lines.map((line, idx) => (
            <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
              <div className="sm:col-span-3 space-y-1">
                {idx === 0 && <label className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "الصنف" : "Product"}</label>}
                <select
                  value={line.product_id}
                  onChange={(e) => {
                    const prod = products.find((p) => String(p.id) === e.target.value);
                    setForm((s) => ({
                      ...s,
                      lines: s.lines.map((l, i) =>
                        i === idx
                          ? { ...l, product_id: e.target.value, description: prod?.name || l.description, unit_price: prod?.price ?? l.unit_price }
                          : l
                      )
                    }));
                  }}
                  className="app-input"
                >
                  <option value="">{isArabic ? "اختر صنفاً (اختياري)" : "Product (optional)"}</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-3 space-y-1">
                {idx === 0 && <label className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "الوصف" : "Description"}</label>}
                <input placeholder={isArabic ? "الوصف" : "Description"} value={line.description} onChange={(e) => setForm((s) => ({ ...s, lines: s.lines.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l)) }))} className="app-input" />
              </div>
              <div className="sm:col-span-1 space-y-1">
                {idx === 0 && <label className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "الكمية" : "Qty"}</label>}
                <input required type="number" step="0.01" min="0.01" aria-label={isArabic ? "الكمية" : "Qty"} placeholder={isArabic ? "الكمية" : "Qty"} value={line.quantity} onChange={(e) => setForm((s) => ({ ...s, lines: s.lines.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)) }))} className="app-input" />
              </div>
              <div className="sm:col-span-2 space-y-1">
                {idx === 0 && <label className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "السعر" : "Price"}</label>}
                <input required type="number" step="0.01" min="0" aria-label={isArabic ? "السعر" : "Price"} placeholder={isArabic ? "السعر" : "Price"} value={line.unit_price} onChange={(e) => setForm((s) => ({ ...s, lines: s.lines.map((l, i) => (i === idx ? { ...l, unit_price: e.target.value } : l)) }))} className="app-input" />
              </div>
              <div className="sm:col-span-1 space-y-1">
                {idx === 0 && <label className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "الخصم" : "Discount"}</label>}
                <input type="number" step="0.01" min="0" aria-label={isArabic ? "الخصم" : "Discount"} placeholder={isArabic ? "خصم" : "Disc"} value={line.discount} onChange={(e) => setForm((s) => ({ ...s, lines: s.lines.map((l, i) => (i === idx ? { ...l, discount: e.target.value } : l)) }))} className="app-input" />
              </div>
              <div className="sm:col-span-1 space-y-1">
                {idx === 0 && <label className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "الضريبة" : "Tax"}</label>}
                <input type="number" step="0.01" min="0" aria-label={isArabic ? "الضريبة" : "Tax"} placeholder={isArabic ? "ضريبة" : "Tax"} value={line.tax} onChange={(e) => setForm((s) => ({ ...s, lines: s.lines.map((l, i) => (i === idx ? { ...l, tax: e.target.value } : l)) }))} className="app-input" />
              </div>
              <button
                type="button"
                disabled={form.lines.length <= 1}
                onClick={() => setForm((s) => ({ ...s, lines: s.lines.filter((_, i) => i !== idx) }))}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-white/10 hover:bg-rose-500/20 disabled:opacity-40 sm:col-span-1"
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setForm((s) => ({ ...s, lines: [...s.lines, emptyLine()] }))}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-3 text-xs font-semibold hover:bg-white/10"
          >
            <Plus size={14} aria-hidden="true" />
            {isArabic ? "إضافة بند" : "Add line"}
          </button>
          <button type="submit" disabled={busy} className="app-btn-primary">
            {isArabic ? "حفظ المستند (مسودة)" : "Save draft"}
          </button>
        </div>
      </form>

      <section className="app-surface app-section space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="app-section-title">{isArabic ? "سجل المستندات" : "Documents list"}</h2>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="app-input max-w-[220px]">
            <option value="">{isArabic ? "كل الأنواع" : "All types"}</option>
            {DOC_TYPES.map((d) => <option key={d.value} value={d.value}>{isArabic ? d.ar : d.en}</option>)}
          </select>
        </div>

        {docs.length === 0 ? (
          <div className="app-empty-state">{isArabic ? "لا توجد مستندات تجارية بعد." : "No commercial documents yet."}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="app-data-table min-w-[760px]">
              <thead>
                <tr>
                  <th>{isArabic ? "الرقم" : "Doc #"}</th>
                  <th>{isArabic ? "النوع" : "Type"}</th>
                  <th>{isArabic ? "الطرف" : "Party"}</th>
                  <th>{isArabic ? "التاريخ" : "Date"}</th>
                  <th>{isArabic ? "الإجمالي" : "Total"}</th>
                  <th>{isArabic ? "الحالة" : "Status"}</th>
                  <th>{isArabic ? "إجراءات" : "Actions"}</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((doc) => (
                  <tr key={doc.id}>
                    <td className="app-number font-semibold">{doc.doc_number}</td>
                    <td>{labelForType(doc.doc_type)}</td>
                    <td>{doc.party_name || "—"}</td>
                    <td className="app-number">{doc.doc_date}</td>
                    <td className="app-number font-semibold">{money((Number(doc.total_cents || 0)) / 100)}</td>
                    <td>{doc.status}</td>
                    <td className="flex flex-wrap gap-1.5">
                      {doc.status === "draft" && (
                        <>
                          <button type="button" disabled={busy} onClick={() => handleAction(doc.id, "post")} className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-1 text-xs font-semibold text-emerald-300">
                            <CheckCircle2 size={12} aria-hidden="true" />
                            {isArabic ? "ترحيل" : "Post"}
                          </button>
                          {CONVERTIBLE.has(doc.doc_type) && (
                            <button type="button" disabled={busy} onClick={() => handleAction(doc.id, "convert")} className="inline-flex items-center gap-1 rounded-lg bg-sky-500/20 px-2 py-1 text-xs font-semibold text-sky-300">
                              <ArrowRightLeft size={12} aria-hidden="true" />
                              {isArabic ? "تحويل" : "Convert"}
                            </button>
                          )}
                          <button type="button" disabled={busy} onClick={() => handleAction(doc.id, "cancel")} className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2 py-1 text-xs font-semibold text-rose-300">
                            <XCircle size={12} aria-hidden="true" />
                            {isArabic ? "إلغاء" : "Cancel"}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
