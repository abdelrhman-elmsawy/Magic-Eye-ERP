import { useCallback, useEffect, useState } from "react";
import { Warehouse, ArrowLeftRight, Barcode, Plus, RefreshCw } from "lucide-react";

import api from "../api";
import { useToast } from "../context/ToastContext";
import { isAdmin } from "../utils/permissions";
import { num } from "../utils/numbers";
import PageHeader from "./ui/PageHeader";

export default function WarehouseManagement({ user, products = [], language = "ar", branchId = null }) {
  const isArabic = language === "ar" || (typeof document !== "undefined" && document.documentElement.dir === "rtl");
  const canWrite = isAdmin(user?.role);
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState("warehouses");
  const [warehouses, setWarehouses] = useState([]);
  const [selectedWhId, setSelectedWhId] = useState(null);
  const [whStock, setWhStock] = useState([]);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [productUnits, setProductUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [whForm, setWhForm] = useState({ code: "", name_ar: "", name_en: "", is_default: false });
  const [assignForm, setAssignForm] = useState({ warehouse_id: "", product_id: "", quantity: "" });
  const [transferForm, setTransferForm] = useState({ from_warehouse_id: "", to_warehouse_id: "", product_id: "", quantity: "", note: "" });
  const [unitForm, setUnitForm] = useState({ unit_name: "", barcode: "", conversion_factor: "1" });

  const loadWarehouses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/warehouses");
      const rows = Array.isArray(res?.data?.data) ? res.data.data : [];
      setWarehouses(rows);
      if (rows.length > 0 && !selectedWhId) setSelectedWhId(rows[0].id);
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تحميل المخازن" : "Failed to load warehouses"), "error");
    } finally {
      setLoading(false);
    }
  }, [isArabic, selectedWhId, showToast]);

  useEffect(() => {
    loadWarehouses();
  }, [branchId, loadWarehouses]);

  useEffect(() => {
    if (!selectedWhId) {
      setWhStock([]);
      return;
    }
    api.get(`/warehouses/${selectedWhId}/stock`)
      .then((res) => setWhStock(Array.isArray(res?.data?.data) ? res.data.data : []))
      .catch(() => setWhStock([]));
  }, [selectedWhId]);

  useEffect(() => {
    if (!selectedProductId) {
      setProductUnits([]);
      return;
    }
    api.get(`/warehouses/units/${selectedProductId}`)
      .then((res) => setProductUnits(Array.isArray(res?.data?.data) ? res.data.data : []))
      .catch(() => setProductUnits([]));
  }, [selectedProductId]);

  async function handleCreateWarehouse(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/warehouses", whForm);
      setWhForm({ code: "", name_ar: "", name_en: "", is_default: false });
      showToast?.(isArabic ? "تم إنشاء المخزن بنجاح" : "Warehouse created", "success");
      await loadWarehouses();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر إنشاء المخزن" : "Failed to create warehouse"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignStock(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/warehouses/stock/assign", {
        warehouse_id: Number(assignForm.warehouse_id),
        product_id: Number(assignForm.product_id),
        quantity: Number(assignForm.quantity)
      });
      setAssignForm({ warehouse_id: "", product_id: "", quantity: "" });
      showToast?.(isArabic ? "تم تحديث رصيد المخزن" : "Stock assigned", "success");
      await loadWarehouses();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تحديث الرصيد" : "Failed to assign stock"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleTransfer(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/warehouses/transfers", {
        from_warehouse_id: Number(transferForm.from_warehouse_id),
        to_warehouse_id: Number(transferForm.to_warehouse_id),
        product_id: Number(transferForm.product_id),
        quantity: Number(transferForm.quantity),
        note: transferForm.note
      });
      setTransferForm({ from_warehouse_id: "", to_warehouse_id: "", product_id: "", quantity: "", note: "" });
      showToast?.(isArabic ? "تم التحويل بين المخازن بنجاح" : "Stock transferred", "success");
      await loadWarehouses();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر التحويل" : "Failed to transfer stock"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddUnit(e) {
    e.preventDefault();
    if (!selectedProductId) return;
    setBusy(true);
    try {
      await api.post("/warehouses/units", {
        product_id: Number(selectedProductId),
        unit_name: unitForm.unit_name,
        barcode: unitForm.barcode,
        conversion_factor: Number(unitForm.conversion_factor)
      });
      setUnitForm({ unit_name: "", barcode: "", conversion_factor: "1" });
      showToast?.(isArabic ? "تمت إضافة الوحدة والباركود" : "Unit added", "success");
      const res = await api.get(`/warehouses/units/${selectedProductId}`);
      setProductUnits(Array.isArray(res?.data?.data) ? res.data.data : []);
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر إضافة الوحدة" : "Failed to add unit"), "error");
    } finally {
      setBusy(false);
    }
  }

  const tabs = [
    { key: "warehouses", label: isArabic ? "المخازن والمخزون" : "Warehouses & Stock", icon: Warehouse },
    { key: "transfers", label: isArabic ? "التخصيص والتحويلات" : "Assign & Transfer", icon: ArrowLeftRight },
    { key: "units", label: isArabic ? "وحدات القياس والباركود" : "Units & Barcodes", icon: Barcode }
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={isArabic ? "المخازن والوحدات" : "Warehouses & Units"}
        description={
          isArabic
            ? "إدارة تعدد المخازن، التحويلات الذرية بين المخازن، وتعدد وحدات القياس والباركود لكل صنف"
            : "Multi-warehouse stock management, atomic transfers, and packaging units/barcodes per product"
        }
        actions={
          <button
            type="button"
            onClick={loadWarehouses}
            disabled={loading}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 text-xs font-semibold hover:bg-white/10"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            {isArabic ? "تحديث" : "Refresh"}
          </button>
        }
      />

      <div className="cb-filter-tabs" role="tablist">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={activeTab === tab.key ? "cb-filter-tab is-active" : "cb-filter-tab"}
            >
              <Icon size={14} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "warehouses" && (
        <div className="grid gap-4">
          {canWrite && (
            <form onSubmit={handleCreateWarehouse} className="app-surface app-section grid grid-cols-1 gap-3 sm:grid-cols-4">
              <input required placeholder={isArabic ? "الكود (مثل WH-01)" : "Code (e.g. WH-01)"} value={whForm.code} onChange={(e) => setWhForm((s) => ({ ...s, code: e.target.value }))} className="app-input" />
              <input required placeholder={isArabic ? "الاسم بالعربية" : "Arabic name"} value={whForm.name_ar} onChange={(e) => setWhForm((s) => ({ ...s, name_ar: e.target.value }))} className="app-input" />
              <input required placeholder={isArabic ? "الاسم بالإنجليزية" : "English name"} value={whForm.name_en} onChange={(e) => setWhForm((s) => ({ ...s, name_en: e.target.value }))} className="app-input" />
              <button type="submit" disabled={busy} className="app-btn-primary inline-flex items-center justify-center gap-1.5">
                <Plus size={14} aria-hidden="true" />
                {isArabic ? "إضافة مخزن" : "Create warehouse"}
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {warehouses.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setSelectedWhId(w.id)}
                className={`app-surface p-4 text-start transition ${selectedWhId === w.id ? "ring-2 ring-sky-400" : ""}`}
              >
                <p className="text-xs text-slate-400">{w.code}</p>
                <p className="mt-1 font-bold">{isArabic ? w.name_ar : w.name_en}</p>
                <p className="mt-2 text-xs text-slate-400 app-number">
                  {isArabic ? `أصناف: ${num(w.sku_count)} · إجمالي وحدات: ${num(w.total_units)}` : `SKUs: ${num(w.sku_count)} · Units: ${num(w.total_units)}`}
                </p>
              </button>
            ))}
          </div>

          <section className="app-surface app-section">
            <h2 className="app-section-title mb-3">{isArabic ? "أرصدة المخزن المحدد" : "Selected warehouse stock"}</h2>
            {whStock.length === 0 ? (
              <div className="app-empty-state">
                {warehouses.length === 0
                  ? (isArabic ? "لا توجد مخازن بعد — استخدم النموذج أعلاه لإنشاء أول مخزن." : "No warehouses yet — use the form above to create your first warehouse.")
                  : (isArabic ? "لا توجد أرصدة مسجلة في هذا المخزن." : "No stock balances recorded in this warehouse.")}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="app-data-table min-w-[560px]">
                  <thead>
                    <tr>
                      <th>{isArabic ? "الصنف" : "Product"}</th>
                      <th>{isArabic ? "الباركود" : "Barcode"}</th>
                      <th>{isArabic ? "الكمية" : "Quantity"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {whStock.map((row) => (
                      <tr key={row.id}>
                        <td>{row.product_name}</td>
                        <td className="app-number">{row.barcode || "—"}</td>
                        <td className="app-number font-semibold">{num(row.quantity)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === "transfers" && canWrite && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <form onSubmit={handleAssignStock} className="app-surface app-section space-y-3">
            <h2 className="app-section-title">{isArabic ? "تخصيص رصيد لمخزن" : "Assign stock to warehouse"}</h2>
            <select required value={assignForm.warehouse_id} onChange={(e) => setAssignForm((s) => ({ ...s, warehouse_id: e.target.value }))} className="app-input">
              <option value="">{isArabic ? "اختر المخزن" : "Select warehouse"}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {isArabic ? w.name_ar : w.name_en}</option>)}
            </select>
            <select required value={assignForm.product_id} onChange={(e) => setAssignForm((s) => ({ ...s, product_id: e.target.value }))} className="app-input">
              <option value="">{isArabic ? "اختر الصنف" : "Select product"}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input required type="number" step="0.01" min="0" placeholder={isArabic ? "الكمية" : "Quantity"} value={assignForm.quantity} onChange={(e) => setAssignForm((s) => ({ ...s, quantity: e.target.value }))} className="app-input" />
            <button type="submit" disabled={busy} className="app-btn-primary w-full">{isArabic ? "حفظ الرصيد" : "Assign stock"}</button>
          </form>

          <form onSubmit={handleTransfer} className="app-surface app-section space-y-3">
            <h2 className="app-section-title">{isArabic ? "تحويل بين مخزنين" : "Transfer between warehouses"}</h2>
            <select required value={transferForm.from_warehouse_id} onChange={(e) => setTransferForm((s) => ({ ...s, from_warehouse_id: e.target.value }))} className="app-input">
              <option value="">{isArabic ? "من مخزن" : "From warehouse"}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {isArabic ? w.name_ar : w.name_en}</option>)}
            </select>
            <select required value={transferForm.to_warehouse_id} onChange={(e) => setTransferForm((s) => ({ ...s, to_warehouse_id: e.target.value }))} className="app-input">
              <option value="">{isArabic ? "إلى مخزن" : "To warehouse"}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {isArabic ? w.name_ar : w.name_en}</option>)}
            </select>
            <select required value={transferForm.product_id} onChange={(e) => setTransferForm((s) => ({ ...s, product_id: e.target.value }))} className="app-input">
              <option value="">{isArabic ? "اختر الصنف" : "Select product"}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input required type="number" step="0.01" min="0.01" placeholder={isArabic ? "الكمية" : "Quantity"} value={transferForm.quantity} onChange={(e) => setTransferForm((s) => ({ ...s, quantity: e.target.value }))} className="app-input" />
            <button type="submit" disabled={busy} className="app-btn-primary w-full">{isArabic ? "تنفيذ التحويل" : "Execute transfer"}</button>
          </form>
        </div>
      )}

      {activeTab === "units" && (
        <div className="grid gap-4">
          <div className="app-surface app-section space-y-3">
            <select value={selectedProductId} onChange={(e) => setSelectedProductId(e.target.value)} className="app-input max-w-md">
              <option value="">{isArabic ? "اختر الصنف لعرض وحداته" : "Select product to view units"}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            {canWrite && selectedProductId && (
              <form onSubmit={handleAddUnit} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <input required placeholder={isArabic ? "اسم الوحدة (مثل كرتونة)" : "Unit name (e.g. Carton)"} value={unitForm.unit_name} onChange={(e) => setUnitForm((s) => ({ ...s, unit_name: e.target.value }))} className="app-input" />
                <input required placeholder={isArabic ? "الباركود" : "Barcode"} value={unitForm.barcode} onChange={(e) => setUnitForm((s) => ({ ...s, barcode: e.target.value }))} className="app-input" />
                <input required type="number" step="0.01" min="0.01" placeholder={isArabic ? "معامل التحويل" : "Conversion factor"} value={unitForm.conversion_factor} onChange={(e) => setUnitForm((s) => ({ ...s, conversion_factor: e.target.value }))} className="app-input" />
                <button type="submit" disabled={busy} className="app-btn-primary">{isArabic ? "إضافة وحدة" : "Add unit"}</button>
              </form>
            )}
          </div>

          <section className="app-surface app-section">
            {productUnits.length === 0 ? (
              <div className="app-empty-state">{isArabic ? "لا توجد وحدات إضافية مسجلة لهذا الصنف." : "No additional units registered for this product."}</div>
            ) : (
              <table className="app-data-table min-w-[520px]">
                <thead>
                  <tr>
                    <th>{isArabic ? "الوحدة" : "Unit"}</th>
                    <th>{isArabic ? "الباركود" : "Barcode"}</th>
                    <th>{isArabic ? "معامل التحويل" : "Factor"}</th>
                  </tr>
                </thead>
                <tbody>
                  {productUnits.map((u) => (
                    <tr key={u.id}>
                      <td>{u.unit_name}</td>
                      <td className="app-number">{u.barcode || "—"}</td>
                      <td className="app-number font-semibold">{num(u.conversion_factor)}</td>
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
