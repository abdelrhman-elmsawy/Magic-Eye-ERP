import {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  Plus,
  Pencil,
  Trash2,
  ShoppingCart,
  PackagePlus,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Boxes,
  DollarSign,
  ScanLine,
  History,
  X,
  Save
} from "lucide-react";

import { num } from "../utils/numbers";
import { money } from "../utils/money"; // Import centralized money helper
import StatCard from "./ui/StatCard";
import PageHeader from "./ui/PageHeader";
import LegacyRecordsBanner from "./ui/LegacyRecordsBanner";
import SavedSearches from "./SavedSearches";
import { getProductByBarcode, getStockMovements } from "../services/productService";
import { isOperationsAdmin, canViewFinancialDetails, canAccessResource } from "../utils/permissions";
import BulkSelectionToolbar from "./BulkSelectionToolbar";
import { getSelectedRows } from "../../shared/bulkExport.mjs";
import { exportRowsToCsv } from "../utils/exportSelectedRows";
import useAccessibleDialog from "../hooks/useAccessibleDialog";
import Stocktakes from "./Stocktakes";

/* =====================================
   HELPERS
===================================== */

const EMPTY_FORM = {
  name: "",
  barcode: "",
  cost_price: "",
  price: "",
  quantity: "",
  min_quantity: "3"
};

// money function is now imported

/* =====================================
   MAIN
===================================== */

export default function Products({
  user,
  products = [],
  customers = [],
  search: externalSearch,
  setSearch: externalSetSearch,
  initialSearch = "",
  sellProduct,
  addProduct,
  updateProduct,
  deleteProduct,
  addStock,
  setInvoice,
  branchId = null
}) {
  const role = String(user?.role || "staff").trim().toLowerCase();
  const isArabic = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  const isAdmin = isOperationsAdmin(role);
  const canViewCosts = canViewFinancialDetails(role);
  const canSell = canAccessResource(role, "sales");
  const canExport = canAccessResource(role, "products");
  const isStaff = ["staff", "cashier"].includes(role);

  const [page, setPage] =
    useState(1);
  const [selectedIds, setSelectedIds] = useState([]);

  const [quickQty, setQuickQty] =
    useState({});

  const [localSearch, setLocalSearch] = useState(initialSearch);
  useEffect(() => {
    setLocalSearch(initialSearch);
  }, [initialSearch]);
  const search = externalSearch ?? localSearch;
  const setSearch = externalSetSearch ?? setLocalSearch;
  const [formOpen, setFormOpen] = useState(false);
  const { dialogRef, titleId } = useAccessibleDialog(formOpen, closeForm);
  const [historyOpen, setHistoryOpen] = useState(false);
  const { dialogRef: historyDialogRef, titleId: historyTitleId } = useAccessibleDialog(historyOpen, closeHistory);
  const [historyProduct, setHistoryProduct] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [barcode, setBarcode] = useState("");
  const [barcodeBusy, setBarcodeBusy] = useState(false);
  const [barcodeMessage, setBarcodeMessage] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");

  const limit = 10;

  const filtered =
    useMemo(() => {
      const q =
        String(search || "")
          .trim()
          .toLowerCase();

      if (!q)
        return products;

      return products.filter(
        (item) =>
          String(
            item.name || ""
          )
            .toLowerCase()
            .includes(q) ||
          String(
            item.barcode || ""
          ).includes(search)
      );
    }, [
      products,
      search
    ]);

  useEffect(() => {
    setPage(1);
    setSelectedIds([]);
  }, [search, user?.id, user?.role, branchId]);

  const pages =
    Math.max(
      1,
      Math.ceil(
        filtered.length /
          limit
      )
    );

  const rows =
    filtered.slice(
      (page - 1) *
        limit,
      page * limit
    );

  const selectedRows = useMemo(
    () => getSelectedRows(filtered, selectedIds),
    [filtered, selectedIds]
  );
  const allVisibleSelected =
    rows.length > 0 &&
    rows.every((item) => selectedIds.includes(String(item.id)));

  function toggleRowSelection(id) {
    const key = String(id);
    setSelectedIds((current) =>
      current.includes(key)
        ? current.filter((value) => value !== key)
        : [...current, key]
    );
  }

  function toggleVisibleRows() {
    const visibleIds = rows.map((item) => String(item.id));
    const allSelected = visibleIds.length > 0 &&
      visibleIds.every((id) => selectedIds.includes(id));
    setSelectedIds((current) => {
      const remaining = current.filter((id) => !visibleIds.includes(id));
      return allSelected ? remaining : [...remaining, ...visibleIds];
    });
  }

  function exportSelectedRows() {
    const columns = [
      { key: "name", label: "Product" },
      { key: "barcode", label: "Barcode" },
      { key: "price", label: "Price" },
      { key: "quantity", label: "Quantity" }
    ];
    const filename = `products-selected-${new Date().toISOString().slice(0, 10)}.csv`;
    if (exportRowsToCsv(filename, selectedRows, columns)) {
      setSelectedIds([]);
    }
  }

  const stats =
    useMemo(() => {
      return {
        totalStock:
          filtered.reduce(
            (
              s,
              x
            ) =>
              s +
              Number(
                x.quantity ||
                  0
              ),
            0
          ),

        lowStock:
          filtered.filter(
            (x) =>
              Number(
                x.quantity ||
                  0
              ) <=
              Number(
                x.min_quantity ||
                  3
              )
          ).length,

        stockValue:
          filtered.reduce(
            (
              s,
              x
            ) =>
              s +
              Number(
                x.quantity ||
                  0
              ) *
                Number(
                  x.cost_price ||
                    0
                ),
            0
          )
      };
    }, [filtered]);

  function openAddForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  }

  function openEditForm(product) {
    setEditingId(product.id);
    setForm({
      name: product.name || "",
      barcode: product.barcode || "",
      cost_price: String(product.cost_price ?? ""),
      price: String(product.price ?? ""),
      quantity: String(product.quantity ?? ""),
      min_quantity: String(product.min_quantity ?? "3")
    });
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  function closeHistory() {
    setHistoryOpen(false);
    setHistoryProduct(null);
    setHistoryRows([]);
    setHistoryPage(1);
    setHistoryTotal(0);
    setHistoryError("");
  }

  async function loadStockHistory(product, page = 1) {
    if (!product) return;
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const result = await getStockMovements(product.id, page);
      setHistoryRows(Array.isArray(result?.data) ? result.data : []);
      setHistoryPage(Number(result?.pagination?.page || page));
      setHistoryTotal(Number(result?.pagination?.total || 0));
    } catch (error) {
      setHistoryError(error.message || "Failed loading stock history");
      setHistoryRows([]);
    } finally {
      setHistoryLoading(false);
    }
  }

  function openStockHistory(product) {
    setHistoryProduct(product);
    setHistoryOpen(true);
    loadStockHistory(product, 1);
  }

  async function saveProduct() {
    if (!form.name.trim() || form.price === "" || form.cost_price === "" || form.quantity === "") return;
    const payload = {
      ...form,
      name: form.name.trim(),
      barcode: form.barcode.trim(),
      price: num(form.price),
      cost_price: num(form.cost_price),
      quantity: num(form.quantity),
      min_quantity: num(form.min_quantity)
    };
    if ((editingId && !updateProduct) || (!editingId && !addProduct)) return;
    if (Object.values(payload).some((value) => typeof value === "number" && value < 0)) return;
    setSaving(true);
    try {
      const result = editingId
        ? await updateProduct?.(editingId, payload)
        : await addProduct?.(payload);
      if (result?.success !== false) closeForm();
    } finally {
      setSaving(false);
    }
  }

  async function sellAndShowInvoice(product, quantity = 1) {
    if (!sellProduct || !product || num(product.quantity) < quantity) {
      setBarcodeMessage("Insufficient stock");
      return false;
    }
    const selectedCustomer = customers.find(
      (customer) => String(customer.id) === String(selectedCustomerId)
    );
    const customerName = selectedCustomer?.name || "Cash";
    const result = await sellProduct?.(
      product.id,
      quantity,
      customerName,
      selectedCustomer?.id || null
    );
    if (result?.success === false) return false;
    const data = result?.data || {};
    setInvoice?.({
      id: data.saleId,
      customer_name: customerName,
      quantity,
      total: num(data.total) || num(product.price) * quantity,
      paid: num(data.total) || num(product.price) * quantity,
      created_at: new Date().toISOString(),
      items: [{ name: product.name, qty: quantity, price: num(product.price) }]
    });
    return true;
  }

  async function sellByBarcode() {
    const code = barcode.trim();
    if (!code || barcodeBusy) return;
    setBarcodeBusy(true);
    setBarcodeMessage("");
    try {
      const product = await getProductByBarcode(code);

      if (!product) {
        setBarcodeMessage("No product found for this barcode");
        return;
      }

      const sold = await sellAndShowInvoice(product, 1);
      if (sold) {
        setBarcode("");
        setBarcodeMessage(`${product.name} sold — invoice ready`);
      }
    } catch (error) {
      setBarcodeMessage(error?.message || "Barcode sale failed");
    } finally {
      setBarcodeBusy(false);
    }
  }

  async function quickSell(id) {
    const qty =
      Number(
        quickQty[id] ||
          1
      );

    if (qty <= 0)
      return;

    const product = products.find((item) => item.id === id);
    await sellAndShowInvoice(product, qty);

    setQuickQty(
      (p) => ({
        ...p,
        [id]: 1
      })
    );
  }

  async function remove(id) {
    const ok =
      window.confirm(
        "Delete product?"
      );

    if (!ok)
      return;

    await deleteProduct?.(
      id
    );
  }

  return (
    <div className="app-page">

      <PageHeader
        title="Products & inventory"
        description="Manage your catalog, stock levels and barcode sales"
      />

      <LegacyRecordsBanner user={user} branchId={branchId} tableFilter="products" />

      <div className="flex justify-end">
        <Stocktakes branchId={branchId} user={user} />
      </div>

      {/* CARDS */}

      {!isStaff && (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <StatCard // Using centralized StatCard
          title="Products"
          value={
            filtered.length
          }
          icon={
            <Boxes size={20} />
          }
        />

        <StatCard // Using centralized StatCard
          title="Units Stock"
          value={
            stats.totalStock
          }
          icon={
            <PackagePlus size={20} />
          }
        />

        <StatCard // Using centralized StatCard
          title="Low Stock"
          value={
            stats.lowStock
          }
          icon={
            <AlertTriangle size={20} />
          }
        />

        {canViewCosts && (
          <StatCard
            title="Stock Value"
            value={money(stats.stockValue)}
            icon={<DollarSign size={20} />}
          />
        )}

      </div>
      )}

      {/* SEARCH */}

      <div className="app-toolbar p-4 grid gap-3 md:grid-cols-[1fr_auto]">

        <input
          value={search}
          onChange={(e) =>
            setSearch(
              e.target.value
            )
          }
          placeholder="Search products..."
          className="flex-1 h-11 rounded-2xl bg-slate-900 border border-white/10 px-4"
        aria-label="Search products..." />

        {isAdmin && (
          <button onClick={openAddForm} className="h-11 px-5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold flex items-center justify-center gap-2">
            <Plus size={18} /> Add Product
          </button>
        )}

        <SavedSearches
          module="products"
          userId={user?.id}
          branchId={branchId}
          query={search}
          onApply={(value) => { setSearch(value); setPage(1); }}
          className="md:col-span-2"
        />

        {canSell && (
        <div className="md:col-span-2 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              aria-label="Sale customer"
              value={selectedCustomerId}
              onChange={(event) => setSelectedCustomerId(event.target.value)}
              className="h-11 sm:w-64 rounded-2xl bg-slate-900 border border-white/10 px-3"
            >
              <option value="">Cash sale (no customer)</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}{customer.phone ? ` — ${customer.phone}` : ""}
                </option>
              ))}
            </select>
            <div className="relative flex-1">
              <ScanLine size={18} className="absolute left-3 top-3.5 text-emerald-300" />
              <input
                aria-label="Scan product barcode to sell"
                value={barcode}
                onChange={(event) => { setBarcode(event.target.value); setBarcodeMessage(""); }}
                onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); sellByBarcode(); } }}
                placeholder="Scan barcode, then press Enter to sell one unit"
                className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 pl-10 pr-4"
              />
            </div>
            <button onClick={sellByBarcode} disabled={barcodeBusy || !barcode.trim()} className="h-11 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-semibold">
              {barcodeBusy ? "Selling..." : "Sell by barcode"}
            </button>
          </div>
          {barcodeMessage && <p role="status" className="mt-2 text-sm text-slate-300">{barcodeMessage}</p>}
        </div>
        )}

      </div>

      {canExport && (
        <BulkSelectionToolbar
          selectedCount={selectedRows.length}
          visibleCount={rows.length}
          allVisibleSelected={allVisibleSelected}
          onToggleVisible={toggleVisibleRows}
          onExport={exportSelectedRows}
          onClear={() => setSelectedIds([])}
        />
      )}

      {/* TABLE */}

      <div className="app-table-surface">

        <div className="overflow-auto">

          <table className={`app-data-table ${isStaff ? "min-w-[850px]" : canViewCosts ? "min-w-[1200px]" : "min-w-[1000px]"}`}>

            <thead className="bg-white/5 text-left">
              <tr>
                {canExport && <th className="p-4">{isArabic ? "تحديد" : "Select"}</th>}
                <th className="p-4">Name</th>
                <th className="p-4">Barcode</th>
                {canViewCosts && <th className="p-4">Cost</th>}
                <th className="p-4">Price</th>
                <th className="p-4">Qty</th>
                {canSell && <th className="p-4">Sell</th>}
                {isAdmin && <th className="p-4">Actions</th>}
              </tr>
            </thead>

            <tbody>

              {rows.map(
                (item) => (
                  <tr
                    key={
                      item.id
                    }
                    className="border-t border-white/5"
                  >
                    {canExport && (
                      <td className="p-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(String(item.id))}
                          onChange={() => toggleRowSelection(item.id)}
                          aria-label={isArabic ? `تحديد المنتج ${item.name}` : `Select product ${item.name}`}
                        />
                      </td>
                    )}
                    <td className="p-4 font-medium">
                      <div className="flex items-center gap-2">
                        <span>{item.name}</span>
                        <button
                          onClick={() => openStockHistory(item)}
                          title={isArabic ? "سجل حركات المخزون" : "Stock movement history"}
                          aria-label={isArabic ? `سجل مخزون ${item.name}` : `Stock history for ${item.name}`}
                          className="p-2 rounded-xl bg-white/5 text-slate-300 hover:bg-white/10"
                        >
                          <History size={15} />
                        </button>
                      </div>
                    </td>

                    <td className="p-4">
                      {item.barcode || "-"}
                    </td>

                    {canViewCosts && <td className="p-4">
                      {money(
                        item.cost_price
                      )}
                    </td>}

                    <td className="p-4">
                      {money(
                        item.price
                      )}
                    </td>

                    <td className="p-4">
                      <span className={`px-3 py-1 rounded-xl ${
                        Number(item.quantity) <= Number(item.min_quantity || 3)
                          ? "bg-red-500/15 text-red-300"
                          : "bg-emerald-500/15 text-emerald-300"
                      }`}>
                        {item.quantity}
                      </span>
                    </td>

                    {canSell && (
                    <td className="p-4">
                      <div className="flex gap-2">

                        <input
                          type="number"
                          aria-label={isArabic ? `كمية ${item.name}` : `Quantity for ${item.name}`}
                          min="1"
                          value={
                            quickQty[item.id] || 1
                          }
                          onChange={(e) =>
                            setQuickQty(
                              (p) => ({
                                ...p,
                                [item.id]:
                                  e.target.value
                              })
                            )
                          }
                          className="w-20 h-10 rounded-xl bg-slate-900 border border-white/10 px-3"
                        />

                        <button
                          onClick={() =>
                            quickSell(
                              item.id
                            )
                          }
                          className="px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500"
                        >
                          <ShoppingCart size={16} />
                        </button>

                      </div>
                    </td>
                    )}

                    {isAdmin && <td className="p-4">

                      <div className="flex gap-2">

                        {isAdmin && (
                          <>
                            <button
                              onClick={() =>
                                addStock?.(
                                  item.id,
                                  1
                                )
                              }
                              title="Add one unit to stock"
                              aria-label="Add one unit to stock"
                              className="p-2 rounded-xl bg-emerald-600/20"
                            >
                              <PackagePlus size={16} />
                            </button>

                            <button
                              onClick={() => openEditForm(item)}
                              title="Edit product"
                              className="p-2 rounded-xl bg-amber-500/20"
                            >
                              <Pencil size={16} />
                            </button>

                            <button
                              onClick={() =>
                                remove(
                                  item.id
                                )
                              }
                              title="Delete product"
                              aria-label="Delete product"
                              className="p-2 rounded-xl bg-red-500/20"
                            >
                              <Trash2 size={16} />
                            </button>
                          </>
                        )}

                      </div>

                    </td>}

                  </tr>
                )
              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* PAGINATION */}

      {pages > 1 && (
      <div className="flex items-center justify-center gap-3">

        <button
          disabled={
            page === 1
          }
          onClick={() =>
            setPage(
              page - 1
            )
          }
          className="p-2 rounded-xl bg-white/5 disabled:opacity-40"
        >
          <ChevronLeft size={18} />
        </button>

        <div className="px-4 py-2 rounded-xl bg-white/5">
          {page} / {pages}
        </div>

        <button
          disabled={
            page === pages
          }
          onClick={() =>
            setPage(
              page + 1
            )
          }
          className="p-2 rounded-xl bg-white/5 disabled:opacity-40"
        >
          <ChevronRight size={18} />
        </button>

      </div>
      )}

      {formOpen && (
        <div className="app-dialog-backdrop fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="app-dialog-panel w-full max-w-2xl rounded-3xl border border-white/10 bg-slate-900 p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h2 id={titleId} className="text-xl font-bold">{editingId ? "Edit Product" : "Add Product"}</h2>
              <button onClick={closeForm} aria-label="Close product dialog" className="p-2 rounded-xl bg-white/5"><X size={18} /></button>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <input autoFocus className="input" placeholder="Product name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Product name" />
              <input className="input" placeholder="Barcode (scan or type)" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} aria-label="Barcode (scan or type)" />
              <input className="input" type="number" min="0" step="0.01" placeholder="Cost price" value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} aria-label="Cost price" />
              <input className="input" type="number" min="0" step="0.01" placeholder="Selling price" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} aria-label="Selling price" />
              <input className="input" type="number" min="0" step="1" placeholder="Opening quantity" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} aria-label="Opening quantity" />
              <input className="input" type="number" min="0" step="1" placeholder="Low stock alert at" value={form.min_quantity} onChange={(e) => setForm({ ...form, min_quantity: e.target.value })} aria-label="Low stock alert at" />
            </div>
            <button disabled={saving} onClick={saveProduct} className="mt-5 w-full h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 font-semibold flex items-center justify-center gap-2">
              <Save size={18} /> {saving ? "Saving..." : editingId ? "Save Product Changes" : "Save Product"}
            </button>
          </section>
        </div>
      )}

      {historyOpen && (
        <div className="app-dialog-backdrop fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <section ref={historyDialogRef} role="dialog" aria-modal="true" aria-labelledby={historyTitleId} tabIndex={-1} className="app-dialog-panel w-full max-w-3xl rounded-3xl border border-white/10 bg-slate-900 p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 id={historyTitleId} className="text-xl font-bold">
                {isArabic ? "حركات مخزون" : "Stock movements"}: {historyProduct?.name}
              </h2>
              <button onClick={closeHistory} aria-label={isArabic ? "إغلاق سجل المخزون" : "Close stock history"} className="p-2 rounded-xl bg-white/5"><X size={18} /></button>
            </div>
            <p className="text-sm text-slate-400 mb-4">
              {isArabic
                ? "السجل يبدأ من تثبيت هذه الميزة؛ لا تتوفر حركات تاريخية أقدم."
                : "History starts with this feature; older movements are not available."}
            </p>
            {historyLoading ? (
              <p className="py-8 text-center text-slate-400">{isArabic ? "جارٍ التحميل..." : "Loading..."}</p>
            ) : historyError ? (
              <p role="alert" className="py-5 text-center text-red-300">{historyError}</p>
            ) : historyRows.length === 0 ? (
              <p className="py-8 text-center text-slate-400">{isArabic ? "لا توجد حركات مسجلة بعد." : "No movements recorded yet."}</p>
            ) : (
              <div className="overflow-auto">
                <table className="app-data-table min-w-[650px] w-full">
                  <thead><tr>
                    <th className="p-3">{isArabic ? "التاريخ" : "Date"}</th>
                    <th className="p-3">{isArabic ? "الحركة" : "Movement"}</th>
                    <th className="p-3">{isArabic ? "التغير" : "Change"}</th>
                    <th className="p-3">{isArabic ? "قبل" : "Before"}</th>
                    <th className="p-3">{isArabic ? "بعد" : "After"}</th>
                    <th className="p-3">{isArabic ? "المرجع" : "Reference"}</th>
                  </tr></thead>
                  <tbody>{historyRows.map((movement) => (
                    <tr key={movement.id} className="border-t border-white/5">
                      <td className="p-3">{movement.created_at}</td>
                      <td className="p-3">{movement.movement_type.replaceAll("_", " ")}</td>
                      <td className={`p-3 ${Number(movement.quantity_delta) < 0 ? "text-red-300" : "text-emerald-300"}`}>
                        {Number(movement.quantity_delta) > 0 ? "+" : ""}{movement.quantity_delta}
                      </td>
                      <td className="p-3">{movement.quantity_before}</td>
                      <td className="p-3">{movement.quantity_after}</td>
                      <td className="p-3">{movement.source_type}{movement.source_id ? ` #${movement.source_id}` : ""}</td>
                    </tr>
                  ))}</tbody>
                </table>
                <div className="flex items-center justify-between pt-4 text-sm text-slate-400">
                  <span>{historyTotal} {isArabic ? "حركة" : "movements"}</span>
                  <div className="flex gap-2">
                    <button disabled={historyPage <= 1} onClick={() => loadStockHistory(historyProduct, historyPage - 1)} className="px-3 py-2 rounded-xl bg-white/5 disabled:opacity-40">{isArabic ? "السابق" : "Previous"}</button>
                    <button disabled={historyPage * 25 >= historyTotal} onClick={() => loadStockHistory(historyProduct, historyPage + 1)} className="px-3 py-2 rounded-xl bg-white/5 disabled:opacity-40">{isArabic ? "التالي" : "Next"}</button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

    </div>
  );
}
