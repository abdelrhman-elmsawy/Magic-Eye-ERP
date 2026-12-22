import { useCallback, useEffect, useState } from "react";
import { Factory, Layers, Plus, RefreshCw, Play, CheckCircle2, XCircle, Trash2 } from "lucide-react";

import api from "../api";
import { useToast } from "../context/ToastContext";
import { num } from "../utils/numbers";
import PageHeader from "./ui/PageHeader";

function emptyComp() {
  return { component_product_id: "", quantity_required: "1" };
}

export default function ManufacturingWorkspace({ products = [], language = "ar", branchId = null }) {
  const isArabic = language === "ar" || (typeof document !== "undefined" && document.documentElement.dir === "rtl");
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState("boms");
  const [boms, setBoms] = useState([]);
  const [orders, setOrders] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [bomForm, setBomForm] = useState({
    bom_code: "",
    name_ar: "",
    name_en: "",
    finished_product_id: "",
    output_quantity: "1",
    components: [emptyComp()]
  });

  const [orderForm, setOrderForm] = useState({
    bom_id: "",
    warehouse_id: "",
    planned_quantity: "1",
    notes: ""
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, oRes, wRes] = await Promise.all([
        api.get("/manufacturing/boms"),
        api.get("/manufacturing/orders"),
        api.get("/warehouses").catch(() => ({ data: { data: [] } }))
      ]);
      setBoms(Array.isArray(bRes?.data?.data) ? bRes.data.data : []);
      setOrders(Array.isArray(oRes?.data?.data) ? oRes.data.data : []);
      setWarehouses(Array.isArray(wRes?.data?.data) ? wRes.data.data : []);
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تحميل بيانات التصنيع" : "Failed to load manufacturing"), "error");
    } finally {
      setLoading(false);
    }
  }, [isArabic, showToast]);

  useEffect(() => {
    loadAll();
  }, [branchId, loadAll]);

  async function handleCreateBom(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/manufacturing/boms", {
        bom_code: bomForm.bom_code,
        name_ar: bomForm.name_ar,
        name_en: bomForm.name_en,
        finished_product_id: Number(bomForm.finished_product_id),
        output_quantity: Number(bomForm.output_quantity),
        components: bomForm.components.map((c) => ({
          component_product_id: Number(c.component_product_id),
          quantity_required: Number(c.quantity_required)
        }))
      });
      setBomForm({ bom_code: "", name_ar: "", name_en: "", finished_product_id: "", output_quantity: "1", components: [emptyComp()] });
      showToast?.(isArabic ? "تم إنشاء قائمة المواد (BOM)" : "BOM created", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر إنشاء قائمة المواد" : "Failed to create BOM"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateOrder(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/manufacturing/orders", {
        bom_id: Number(orderForm.bom_id),
        warehouse_id: Number(orderForm.warehouse_id),
        planned_quantity: Number(orderForm.planned_quantity),
        notes: orderForm.notes
      });
      setOrderForm({ bom_id: "", warehouse_id: "", planned_quantity: "1", notes: "" });
      showToast?.(isArabic ? "تم إنشاء أمر التصنيع" : "Production order created", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر إنشاء أمر التصنيع" : "Failed to create order"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleOrderAction(id, action) {
    setBusy(true);
    try {
      await api.post(`/manufacturing/orders/${id}/${action}`);
      showToast?.(
        isArabic
          ? { start: "بدأ التنفيذ", complete: "اكتمل التصنيع وتم تحديث المخزون", cancel: "تم إلغاء الأمر" }[action]
          : `Order ${action}ed`,
        "success"
      );
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تنفيذ الإجراء" : "Action failed"), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={isArabic ? "التصنيع والإنتاج" : "Manufacturing"}
        description={
          isArabic
            ? "قوائم المواد (BOM) وأوامر التصنيع مع الخصم الذري للخامات وإضافة المنتج التام للمخزن"
            : "Bills of material (BOM) and production orders with atomic raw-material consumption"
        }
        actions={
          <button type="button" onClick={loadAll} disabled={loading} className="inline-flex h-9 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 text-xs font-semibold hover:bg-white/10">
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            {isArabic ? "تحديث" : "Refresh"}
          </button>
        }
      />

      <div className="cb-filter-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={activeTab === "boms"} onClick={() => setActiveTab("boms")} className={activeTab === "boms" ? "cb-filter-tab is-active" : "cb-filter-tab"}>
          <Layers size={14} aria-hidden="true" />
          <span>{isArabic ? "قوائم المواد (BOM)" : "Bills of Material"}</span>
        </button>
        <button type="button" role="tab" aria-selected={activeTab === "orders"} onClick={() => setActiveTab("orders")} className={activeTab === "orders" ? "cb-filter-tab is-active" : "cb-filter-tab"}>
          <Factory size={14} aria-hidden="true" />
          <span>{isArabic ? "أوامر التصنيع" : "Production Orders"}</span>
        </button>
      </div>

      {activeTab === "boms" && (
        <div className="grid gap-4">
          <form onSubmit={handleCreateBom} className="app-surface app-section space-y-3">
            <h2 className="app-section-title">{isArabic ? "إنشاء قائمة مواد جديدة" : "New BOM"}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "كود القائمة" : "BOM Code"}</span>
                <input required placeholder={isArabic ? "BOM-01" : "BOM-01"} value={bomForm.bom_code} onChange={(e) => setBomForm((s) => ({ ...s, bom_code: e.target.value }))} className="app-input" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "الاسم بالعربية" : "Arabic Name"}</span>
                <input required placeholder={isArabic ? "الاسم بالعربية" : "Arabic name"} value={bomForm.name_ar} onChange={(e) => setBomForm((s) => ({ ...s, name_ar: e.target.value }))} className="app-input" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "الاسم بالإنجليزية" : "English Name"}</span>
                <input required placeholder={isArabic ? "الاسم بالإنجليزية" : "English name"} value={bomForm.name_en} onChange={(e) => setBomForm((s) => ({ ...s, name_en: e.target.value }))} className="app-input" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "المنتج التام" : "Finished Product"}</span>
                <select required value={bomForm.finished_product_id} onChange={(e) => setBomForm((s) => ({ ...s, finished_product_id: e.target.value }))} className="app-input">
                  <option value="">{isArabic ? "اختر المنتج التام" : "Select finished product"}</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "كمية الناتج" : "Output Qty"}</span>
                <input required type="number" step="0.01" min="0.01" placeholder="1" value={bomForm.output_quantity} onChange={(e) => setBomForm((s) => ({ ...s, output_quantity: e.target.value }))} className="app-input" />
              </label>
            </div>

            <div className="space-y-2">
              {bomForm.components.map((c, idx) => (
                <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-6 items-end">
                  <label className="sm:col-span-3 space-y-1">
                    {idx === 0 && <span className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "المكوّن / الخامة" : "Component Product"}</span>}
                    <select required value={c.component_product_id} onChange={(e) => setBomForm((s) => ({ ...s, components: s.components.map((x, i) => (i === idx ? { ...x, component_product_id: e.target.value } : x)) }))} className="app-input">
                      <option value="">{isArabic ? "اختر الخامة / المكون" : "Component product"}</option>
                      {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </label>
                  <label className="sm:col-span-2 space-y-1">
                    {idx === 0 && <span className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "كمية المكوّن" : "Component Qty"}</span>}
                    <input required type="number" step="0.01" min="0.01" placeholder={isArabic ? "الكمية المطلوبة" : "Qty required"} value={c.quantity_required} onChange={(e) => setBomForm((s) => ({ ...s, components: s.components.map((x, i) => (i === idx ? { ...x, quantity_required: e.target.value } : x)) }))} className="app-input" />
                  </label>
                  <button type="button" disabled={bomForm.components.length <= 1} onClick={() => setBomForm((s) => ({ ...s, components: s.components.filter((_, i) => i !== idx) }))} className="inline-flex h-10 items-center justify-center rounded-xl border border-white/10 hover:bg-rose-500/20 disabled:opacity-40">
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setBomForm((s) => ({ ...s, components: [...s.components, emptyComp()] }))} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-3 text-xs font-semibold hover:bg-white/10">
                <Plus size={14} aria-hidden="true" />
                {isArabic ? "إضافة مكون" : "Add component"}
              </button>
              <button type="submit" disabled={busy} className="app-btn-primary">{isArabic ? "حفظ القائمة" : "Save BOM"}</button>
            </div>
          </form>

          <section className="app-surface app-section">
            {boms.length === 0 ? (
              <div className="app-empty-state">{isArabic ? "لا توجد قوائم مواد مسجلة." : "No BOMs registered yet."}</div>
            ) : (
              <table className="app-data-table min-w-[600px]">
                <thead>
                  <tr>
                    <th>{isArabic ? "الكود" : "Code"}</th>
                    <th>{isArabic ? "الاسم" : "Name"}</th>
                    <th>{isArabic ? "المنتج التام" : "Finished product"}</th>
                    <th>{isArabic ? "الناتج" : "Output qty"}</th>
                  </tr>
                </thead>
                <tbody>
                  {boms.map((b) => (
                    <tr key={b.id}>
                      <td className="app-number font-semibold">{b.bom_code}</td>
                      <td>{isArabic ? b.name_ar : b.name_en}</td>
                      <td>{b.finished_product_name || "—"}</td>
                      <td className="app-number">{num(b.output_quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}

      {activeTab === "orders" && (
        <div className="grid gap-4">
          <form onSubmit={handleCreateOrder} className="app-surface app-section grid grid-cols-1 gap-3 sm:grid-cols-4">
            <select required value={orderForm.bom_id} onChange={(e) => setOrderForm((s) => ({ ...s, bom_id: e.target.value }))} className="app-input">
              <option value="">{isArabic ? "اختر قائمة المواد" : "Select BOM"}</option>
              {boms.map((b) => <option key={b.id} value={b.id}>{b.bom_code} — {isArabic ? b.name_ar : b.name_en}</option>)}
            </select>
            <select required value={orderForm.warehouse_id} onChange={(e) => setOrderForm((s) => ({ ...s, warehouse_id: e.target.value }))} className="app-input">
              <option value="">{isArabic ? "اختر المخزن" : "Select warehouse"}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {isArabic ? w.name_ar : w.name_en}</option>)}
            </select>
            <input required type="number" step="0.01" min="0.01" placeholder={isArabic ? "الكمية المخططة" : "Planned qty"} value={orderForm.planned_quantity} onChange={(e) => setOrderForm((s) => ({ ...s, planned_quantity: e.target.value }))} className="app-input" />
            <button type="submit" disabled={busy} className="app-btn-primary">{isArabic ? "إنشاء أمر تصنيع" : "Create order"}</button>
          </form>

          <section className="app-surface app-section">
            {orders.length === 0 ? (
              <div className="app-empty-state">{isArabic ? "لا توجد أوامر تصنيع مسجلة." : "No production orders yet."}</div>
            ) : (
              <table className="app-data-table min-w-[680px]">
                <thead>
                  <tr>
                    <th>{isArabic ? "رقم الأمر" : "Order #"}</th>
                    <th>{isArabic ? "الكمية" : "Qty"}</th>
                    <th>{isArabic ? "الحالة" : "Status"}</th>
                    <th>{isArabic ? "إجراءات" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="app-number font-semibold">{o.order_number}</td>
                      <td className="app-number">{num(o.planned_quantity)}</td>
                      <td>{o.status}</td>
                      <td className="flex flex-wrap gap-1.5">
                        {o.status === "draft" && (
                          <>
                            <button type="button" disabled={busy} onClick={() => handleOrderAction(o.id, "start")} className="inline-flex items-center gap-1 rounded bg-sky-500/20 px-2 py-1 text-xs font-semibold text-sky-300"><Play size={12} aria-hidden="true" />{isArabic ? "بدء" : "Start"}</button>
                            <button type="button" disabled={busy} onClick={() => handleOrderAction(o.id, "cancel")} className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-1 text-xs font-semibold text-rose-300"><XCircle size={12} aria-hidden="true" />{isArabic ? "إلغاء" : "Cancel"}</button>
                          </>
                        )}
                        {o.status === "in_progress" && (
                          <button type="button" disabled={busy} onClick={() => handleOrderAction(o.id, "complete")} className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-1 text-xs font-semibold text-emerald-300"><CheckCircle2 size={12} aria-hidden="true" />{isArabic ? "إنهاء وإضافة للمخزن" : "Complete"}</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
