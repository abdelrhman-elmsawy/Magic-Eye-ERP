import {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Phone,
  MessageCircle,
  Truck,
  Wallet,
  ShoppingBag,
  X,
  ChevronLeft,
  ChevronRight,
  Building2,
  CheckCircle2
} from "lucide-react";

import { num } from "../utils/numbers";
import { money } from "../utils/money";
import { normalizePhone } from "../utils/phone"; // Centralized phone utility
import { isOperationsAdmin, canViewFinancialDetails, canAccessResource } from "../utils/permissions";
import StatCard from "./ui/StatCard"; // Centralized StatCard
import PageHeader from "./ui/PageHeader";
import SavedSearches from "./SavedSearches";
import BulkSelectionToolbar from "./BulkSelectionToolbar";
import { getSelectedRows } from "../../shared/bulkExport.mjs";
import { exportRowsToCsv } from "../utils/exportSelectedRows";
import useAccessibleDialog from "../hooks/useAccessibleDialog";

export default function Suppliers({
  suppliers = [],
  purchases = [],
  addSupplier,
  updateSupplier,
  deleteSupplier,
  user,
  initialSearch = "",
  branchId = null
}) {
  const isArabic = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  // Keep the frontend action gate aligned with backend operations-admin access.
  const adminAccess = isOperationsAdmin(user?.role);
  const canViewFinancial = canViewFinancialDetails(user?.role);
  const canExportSuppliers = canAccessResource(user?.role, "suppliers");

  const [search, setSearch] =
    useState(initialSearch);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  const [page, setPage] =
    useState(1);
  const [selectedIds, setSelectedIds] = useState([]);

  const [open, setOpen] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [editMode, setEditMode] =
    useState(false);

  const [currentId, setCurrentId] =
    useState(null);

  const [form, setForm] =
    useState({
      name: "",
      phone: "",
      company: "",
      address: ""
    });

  const limit = 10;

  /* ===============================
     FILTER
  =============================== */

  const filtered =
    useMemo(() => {
      const q =
        search
          .trim()
          .toLowerCase();

      return suppliers.filter(
        (x) =>
          String(
            x.name || ""
          )
            .toLowerCase()
            .includes(q) ||

          String(
            x.phone || ""
          ).includes(search) ||

          String(
            x.company || ""
          )
            .toLowerCase()
            .includes(q) ||

          String(
            x.address || ""
          )
            .toLowerCase()
            .includes(q)
      );
    }, [
      suppliers,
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

  useEffect(() => {
    if (page > pages) {
      setPage(pages);
    }
  }, [page, pages]);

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
      { key: "name", label: "Supplier" },
      { key: "phone", label: "Phone" },
      { key: "company", label: "Company" }
    ];
    const filename = `suppliers-selected-${new Date().toISOString().slice(0, 10)}.csv`;
    if (exportRowsToCsv(filename, selectedRows, columns)) {
      setSelectedIds([]);
    }
  }

  /* ===============================
     STATS
  =============================== */

  const totalPurchases =
    purchases.reduce(
      (s, x) =>
        s +
        num(x.total),
      0
    );

  const totalOrders =
    purchases.length;

  const activeSuppliers =
    suppliers.filter(
      (x) =>
        x.name ||
        x.company
    ).length;

  function getStats(name) {
    const rows =
      purchases.filter(
        (x) =>
          x.supplier_name ===
          name
      );

    return {
      count:
        rows.length,

      total:
        rows.reduce(
          (
            s,
            x
          ) =>
            s +
            num(
              x.total
            ),
          0
        )
    };
  }

  /* ===============================
     FORM
  =============================== */

  function resetForm() {
    setForm({
      name: "",
      phone: "",
      company: "",
      address: ""
    });

    setCurrentId(
      null
    );

    setEditMode(
      false
    );
  }

  function openAdd() {
    resetForm();
    setOpen(true);
  }

  function openEdit(item) {
    setEditMode(true);
    setCurrentId(
      item.id
    );

    setForm({
      name:
        item.name || "",
      phone:
        item.phone || "",
      company:
        item.company || "",
      address:
        item.address || ""
    });

    setOpen(true);
  }

  async function save() {
    if (
      !form.name.trim()
    ) {
      alert(
        "Supplier name required"
      );
      return;
    }

    try {
      setLoading(true);

      if (
        editMode
      ) {
        await updateSupplier?.(
          currentId,
          form
        );
      } else {
        await addSupplier?.(
          form
        );
      }

      setOpen(false);
      resetForm();

    } finally {
      setLoading(false);
    }
  }

  async function remove(id) {
    const ok =
      window.confirm(
        "Delete supplier?"
      );

    if (!ok)
      return;

    await deleteSupplier?.(
      id
    );
  }

  return (
    <div className="app-page">

      <PageHeader
        title="Suppliers"
        description="Vendor management system"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <StatCard // Using centralized StatCard
          title="Suppliers"
          value={suppliers.length}
          icon={<Truck size={20} />}
        />

        <StatCard // Using centralized StatCard
          title="Orders"
          value={totalOrders}
          icon={<ShoppingBag size={20} />}
        />

        {canViewFinancial && (
          <StatCard
            title="Purchased"
            value={money(totalPurchases)}
            icon={<Wallet size={20} />}
          />
        )}

        <StatCard // Using centralized StatCard
          title="Active"
          value={activeSuppliers}
          icon={<Building2 size={20} />}
        />

      </div>

      <div className="app-toolbar p-4 grid md:grid-cols-2 gap-3">

        <div className="relative">
          <Search
            size={18}
            className="absolute left-3 top-3.5 text-slate-400"
          />

          <input
            placeholder="Search supplier..."
            value={search}
            onChange={(e) =>
              setSearch(
                e.target.value
              )
            }
            className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 pl-10 pr-4"
          aria-label="Search supplier..." />
        </div>

        {adminAccess && (
          <button
            type="button"
            onClick={openAdd}
            className="h-11 px-5 w-auto shrink-0 whitespace-nowrap rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center justify-center gap-2"
          >
            <Plus size={18} />
            Add Supplier
          </button>
        )}

        <SavedSearches
          module="suppliers"
          userId={user?.id}
          branchId={branchId}
          query={search}
          onApply={(value) => { setSearch(value); setPage(1); }}
          className="md:col-span-2"
        />

      </div>

      {canExportSuppliers && (
        <BulkSelectionToolbar
          selectedCount={selectedRows.length}
          visibleCount={rows.length}
          allVisibleSelected={allVisibleSelected}
          onToggleVisible={toggleVisibleRows}
          onExport={exportSelectedRows}
          onClear={() => setSelectedIds([])}
        />
      )}

      <div className="app-table-surface">
        <div className="overflow-auto">
        <table className="app-data-table min-w-[1100px]">

          <thead className="bg-white/5 text-left">
            <tr>
              {canExportSuppliers && <th className="p-4">{isArabic ? "تحديد" : "Select"}</th>}
              <th className="p-4">Name</th>
              <th className="p-4">Phone</th>
              <th className="p-4">Company</th>
              <th className="p-4">Orders</th>
              {canViewFinancial && <th className="p-4">Total</th>}
              <th className="p-4">Actions</th>
            </tr>
          </thead>

          <tbody>

            {rows.map(
              (item) => {
                const s =
                  getStats(
                    item.name
                  );

                const phone =
                  normalizePhone( // Using centralized normalizePhone
                    item.phone
                  );

                return (
                  <tr
                    key={item.id}
                    className="border-t border-white/5"
                  >
                    {canExportSuppliers && (
                      <td className="p-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(String(item.id))}
                          onChange={() => toggleRowSelection(item.id)}
                          aria-label={isArabic ? `تحديد المورد ${item.name}` : `Select supplier ${item.name}`}
                        />
                      </td>
                    )}
                    <td className="p-4 font-medium">
                      {item.name}
                    </td>

                    <td className="p-4">
                      {item.phone || "-"}
                    </td>

                    <td className="p-4 text-slate-400">
                      {item.company || "-"}
                    </td>

                    <td className="p-4">
                      {s.count}
                    </td>

                    {canViewFinancial && <td className="p-4 font-semibold">
                      {money(s.total)}
                    </td>}

                    <td className="p-4">

                      <div className="flex gap-2 flex-wrap">

                        {phone && (
                          <>
                            <a
                              href={`tel:${phone}`}
                              className="p-2 rounded-xl bg-sky-600/20"
                            >
                              <Phone size={16} />
                            </a>

                            <a
                              href={`https://wa.me/2${phone}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-2 rounded-xl bg-emerald-600/20"
                            >
                              <MessageCircle size={16} />
                            </a>
                          </>
                        )}

                        {adminAccess && (
                          <>
                            <button
                              onClick={() =>
                                openEdit(item)
                              }
                              className="p-2 rounded-xl bg-amber-500/20"
                            >
                              <Pencil size={16} />
                            </button>

                            <button
                              onClick={() =>
                                remove(item.id)
                              }
                              className="p-2 rounded-xl bg-red-500/20"
                            >
                              <Trash2 size={16} />
                            </button>
                          </>
                        )}

                      </div>

                    </td>

                  </tr>
                );
              }
            )}

            {!rows.length && (
              <tr>
                <td
                  colSpan={5 + (canViewFinancial ? 1 : 0) + (canExportSuppliers ? 1 : 0)}
                  className="p-8 text-center text-slate-400"
                >
                  No suppliers found
                </td>
              </tr>
            )}

          </tbody>

        </table>
        </div>
      </div>

      <div className="flex items-center justify-center gap-3">

        <button
          disabled={page === 1}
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
          disabled={page === pages}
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

      <SupplierModal
        open={open}
        setOpen={setOpen}
        editMode={editMode}
        form={form}
        setForm={setForm}
        loading={loading}
        save={save}
        onClose={resetForm}
      />

    </div>
  );
}

function SupplierModal({
  open,
  setOpen,
  editMode,
  form,
  setForm,
  loading,
  save,
  onClose
}) {
  function close() { setOpen(false); onClose?.(); }
  const { dialogRef, titleId } = useAccessibleDialog(open, close);
  if (!open) return null;

  const updateField = (field) => (event) => {
    const value = event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
  };

  return (
    <div className="app-dialog-backdrop fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="app-dialog-panel w-full max-w-xl rounded-3xl border border-white/10 bg-slate-900 p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 id={titleId} className="text-xl font-bold">
            {editMode ? "Edit Supplier" : "Add Supplier"}
          </h2>
          <button type="button" onClick={close} className="p-2 rounded-xl bg-white/5" aria-label="Close supplier dialog">
            <X size={18} />
          </button>
        </div>
        <div className="grid gap-4">
          <input className="input" placeholder="Supplier Name" value={form.name} onChange={updateField("name")} aria-label="Supplier Name" />
          <input className="input" placeholder="Phone" value={form.phone} onChange={updateField("phone")} aria-label="Phone" />
          <input className="input" placeholder="Company" value={form.company} onChange={updateField("company")} aria-label="Company" />
          <input className="input" placeholder="Address" value={form.address} onChange={updateField("address")} aria-label="Address" />
          <button disabled={loading} onClick={save} className="h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold disabled:opacity-70">
            {loading ? "Saving..." : "Save Supplier"}
          </button>
        </div>
      </section>
    </div>
  );
}
