import { useCallback, useEffect, useState } from "react";
import { Building, ScrollText, Receipt, Users, RefreshCw, Plus, CheckCircle2 } from "lucide-react";

import api from "../api";
import { useToast } from "../context/ToastContext";
import { money } from "../utils/money";
import PageHeader from "./ui/PageHeader";

export default function FinanceOps({ customers = [], suppliers = [], language = "ar", branchId = null }) {
  const isArabic = language === "ar" || (typeof document !== "undefined" && document.documentElement.dir === "rtl");
  const { showToast } = useToast();
  const today = new Date().toISOString().slice(0, 10);

  const [activeTab, setActiveTab] = useState("assets");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [assets, setAssets] = useState([]);
  const [checks, setChecks] = useState([]);
  const [expenses, setExpenses] = useState([]);

  const [assetForm, setAssetForm] = useState({
    asset_code: "",
    name_ar: "",
    name_en: "",
    category: "equipment",
    purchase_date: today,
    cost: "",
    salvage: "0",
    useful_life_months: "60"
  });

  const [checkForm, setCheckForm] = useState({
    check_number: "",
    direction: "receivable",
    bank_name: "",
    party_name: "",
    due_date: today,
    amount: ""
  });

  const [expForm, setExpForm] = useState({
    category: "operating",
    description: "",
    expense_date: today,
    amount: ""
  });

  // Subledger state
  const [partyType, setPartyType] = useState("customer");
  const [partyId, setPartyId] = useState("");
  const [statement, setStatement] = useState(null);
  const [entryForm, setEntryForm] = useState({
    entry_type: "invoice",
    entry_date: today,
    debit: "",
    credit: "",
    description: ""
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, cRes, eRes] = await Promise.all([
        api.get("/finance-ops/assets"),
        api.get("/finance-ops/checks"),
        api.get("/finance-ops/expenses")
      ]);
      setAssets(Array.isArray(aRes?.data?.data) ? aRes.data.data : []);
      setChecks(Array.isArray(cRes?.data?.data) ? cRes.data.data : []);
      setExpenses(Array.isArray(eRes?.data?.data) ? eRes.data.data : []);
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تحميل البيانات المالية" : "Failed to load finance ops"), "error");
    } finally {
      setLoading(false);
    }
  }, [isArabic, showToast]);

  useEffect(() => {
    loadAll();
  }, [branchId, loadAll]);

  async function handleCreateAsset(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/finance-ops/assets", {
        asset_code: assetForm.asset_code,
        name_ar: assetForm.name_ar,
        name_en: assetForm.name_en,
        category: assetForm.category,
        purchase_date: assetForm.purchase_date,
        cost_cents: Math.round(Number(assetForm.cost) * 100),
        salvage_cents: Math.round(Number(assetForm.salvage || 0) * 100),
        useful_life_months: Number(assetForm.useful_life_months)
      });
      setAssetForm({ asset_code: "", name_ar: "", name_en: "", category: "equipment", purchase_date: today, cost: "", salvage: "0", useful_life_months: "60" });
      showToast?.(isArabic ? "تم تسجيل الأصل الثابت" : "Fixed asset registered", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تسجيل الأصل" : "Failed to create asset"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleDepreciate(id) {
    setBusy(true);
    try {
      await api.post(`/finance-ops/assets/${id}/depreciate`, { period_date: today });
      showToast?.(isArabic ? "تم احتساب قسط الإهلاك" : "Depreciation recorded", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر احتساب الإهلاك" : "Failed to depreciate"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCheck(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/finance-ops/checks", {
        check_number: checkForm.check_number,
        direction: checkForm.direction,
        bank_name: checkForm.bank_name,
        party_name: checkForm.party_name,
        due_date: checkForm.due_date,
        amount_cents: Math.round(Number(checkForm.amount) * 100)
      });
      setCheckForm({ check_number: "", direction: "receivable", bank_name: "", party_name: "", due_date: today, amount: "" });
      showToast?.(isArabic ? "تم تسجيل الشيك" : "Check registered", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تسجيل الشيك" : "Failed to register check"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckStatus(id, status) {
    setBusy(true);
    try {
      await api.post(`/finance-ops/checks/${id}/status`, { status });
      showToast?.(isArabic ? "تم تحديث حالة الشيك" : "Check status updated", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تحديث الحالة" : "Invalid transition"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateExpense(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/finance-ops/expenses", {
        category: expForm.category,
        description: expForm.description,
        expense_date: expForm.expense_date,
        amount_cents: Math.round(Number(expForm.amount) * 100)
      });
      setExpForm({ category: "operating", description: "", expense_date: today, amount: "" });
      showToast?.(isArabic ? "تم حفظ مسودة المصروف" : "Expense draft created", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تسجيل المصروف" : "Failed to create expense"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handlePostExpense(id) {
    setBusy(true);
    try {
      await api.post(`/finance-ops/expenses/${id}/post`);
      showToast?.(isArabic ? "تم ترحيل المصروف" : "Expense posted", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر ترحيل المصروف" : "Failed to post expense"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function loadStatement() {
    if (!partyId) return;
    setBusy(true);
    try {
      const res = await api.get(`/subledgers/statement/${partyType}/${partyId}`);
      setStatement(res?.data?.data || null);
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تحميل كشف الحساب" : "Failed to load statement"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleSubledgerEntry(e) {
    e.preventDefault();
    if (!partyId) return;
    setBusy(true);
    try {
      await api.post("/subledgers/entries", {
        party_type: partyType,
        party_id: Number(partyId),
        entry_type: entryForm.entry_type,
        entry_date: entryForm.entry_date,
        debit_cents: Math.round(Number(entryForm.debit || 0) * 100),
        credit_cents: Math.round(Number(entryForm.credit || 0) * 100),
        description: entryForm.description
      });
      setEntryForm({ entry_type: "invoice", entry_date: today, debit: "", credit: "", description: "" });
      showToast?.(isArabic ? "تم تسجيل الحركة في كشف الحساب" : "Subledger entry recorded", "success");
      await loadStatement();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تسجيل الحركة" : "Failed to record entry"), "error");
    } finally {
      setBusy(false);
    }
  }

  const partyOptions = partyType === "customer" ? customers : suppliers;

  const tabs = [
    { key: "assets", label: isArabic ? "الأصول الثابتة" : "Fixed Assets", icon: Building },
    { key: "checks", label: isArabic ? "سجل الشيكات" : "Checks Register", icon: ScrollText },
    { key: "expenses", label: isArabic ? "المصروفات" : "Expenses", icon: Receipt },
    { key: "subledgers", label: isArabic ? "كشوف الحسابات الفرعية" : "Subledgers", icon: Users }
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={isArabic ? "الأصول والشيكات والمصروفات" : "Finance Operations"}
        description={
          isArabic
            ? "الأصول الثابتة والإهلاك، سجل الشيكات، المصروفات التشغيلية، وكشوف حسابات العملاء والموردين"
            : "Fixed assets & depreciation, checks lifecycle, operational expenses, and party subledgers"
        }
        actions={
          <button type="button" onClick={loadAll} disabled={loading} className="inline-flex h-9 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 text-xs font-semibold hover:bg-white/10">
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            {isArabic ? "تحديث" : "Refresh"}
          </button>
        }
      />

      <div className="cb-filter-tabs" role="tablist">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button key={tab.key} type="button" role="tab" aria-selected={activeTab === tab.key} onClick={() => setActiveTab(tab.key)} className={activeTab === tab.key ? "cb-filter-tab is-active" : "cb-filter-tab"}>
              <Icon size={14} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "assets" && (
        <div className="grid gap-4">
          <form onSubmit={handleCreateAsset} className="app-surface app-section grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6 items-end">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "كود الأصل" : "Asset code"}</span>
              <input required placeholder={isArabic ? "FA-01" : "FA-01"} value={assetForm.asset_code} onChange={(e) => setAssetForm((s) => ({ ...s, asset_code: e.target.value }))} className="app-input" />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "الاسم بالعربية" : "Arabic name"}</span>
              <input required placeholder={isArabic ? "الاسم بالعربية" : "Arabic name"} value={assetForm.name_ar} onChange={(e) => setAssetForm((s) => ({ ...s, name_ar: e.target.value }))} className="app-input" />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "الاسم بالإنجليزية" : "English name"}</span>
              <input required placeholder={isArabic ? "الاسم بالإنجليزية" : "English name"} value={assetForm.name_en} onChange={(e) => setAssetForm((s) => ({ ...s, name_en: e.target.value }))} className="app-input" />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "التكلفة" : "Cost"}</span>
              <input required type="number" step="0.01" min="0.01" placeholder="0.00" value={assetForm.cost} onChange={(e) => setAssetForm((s) => ({ ...s, cost: e.target.value }))} className="app-input" />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-400 block">{isArabic ? "العمر الإنتاجي (شهور)" : "Useful life (months)"}</span>
              <input required type="number" min="1" placeholder="60" value={assetForm.useful_life_months} onChange={(e) => setAssetForm((s) => ({ ...s, useful_life_months: e.target.value }))} className="app-input" />
            </label>
            <button type="submit" disabled={busy} className="app-btn-primary inline-flex items-center justify-center gap-1.5"><Plus size={14} aria-hidden="true" />{isArabic ? "إضافة" : "Add"}</button>
          </form>

          <section className="app-surface app-section">
            {assets.length === 0 ? (
              <div className="app-empty-state">{isArabic ? "لا توجد أصول ثابتة مسجلة." : "No fixed assets registered."}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="app-data-table min-w-[700px]">
                  <thead>
                    <tr>
                      <th>{isArabic ? "الكود" : "Code"}</th>
                      <th>{isArabic ? "الأصل" : "Asset"}</th>
                      <th>{isArabic ? "التكلفة" : "Cost"}</th>
                      <th>{isArabic ? "مجمع الإهلاك" : "Accum. Dep."}</th>
                      <th>{isArabic ? "الحالة" : "Status"}</th>
                      <th>{isArabic ? "إجراء" : "Action"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assets.map((a) => (
                      <tr key={a.id}>
                        <td className="app-number font-semibold">{a.asset_code}</td>
                        <td>{isArabic ? a.name_ar : a.name_en}</td>
                        <td className="app-number">{money(Number(a.cost_cents) / 100)}</td>
                        <td className="app-number">{money(Number(a.accumulated_depreciation_cents) / 100)}</td>
                        <td>{a.status}</td>
                        <td>
                          {a.status === "active" && (
                            <button type="button" disabled={busy} onClick={() => handleDepreciate(a.id)} className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-300">
                              {isArabic ? "تسجيل إهلاك" : "Depreciate"}
                            </button>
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
      )}

      {activeTab === "checks" && (
        <div className="grid gap-4">
          <form onSubmit={handleCreateCheck} className="app-surface app-section grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <input required placeholder={isArabic ? "رقم الشيك" : "Check #"} value={checkForm.check_number} onChange={(e) => setCheckForm((s) => ({ ...s, check_number: e.target.value }))} className="app-input" />
            <select value={checkForm.direction} onChange={(e) => setCheckForm((s) => ({ ...s, direction: e.target.value }))} className="app-input">
              <option value="receivable">{isArabic ? "وارد (قبض)" : "Receivable"}</option>
              <option value="payable">{isArabic ? "صادر (دفع)" : "Payable"}</option>
            </select>
            <input placeholder={isArabic ? "البنك" : "Bank"} value={checkForm.bank_name} onChange={(e) => setCheckForm((s) => ({ ...s, bank_name: e.target.value }))} className="app-input" />
            <input type="date" required value={checkForm.due_date} onChange={(e) => setCheckForm((s) => ({ ...s, due_date: e.target.value }))} className="app-input" />
            <input required type="number" step="0.01" min="0.01" placeholder={isArabic ? "المبلغ" : "Amount"} value={checkForm.amount} onChange={(e) => setCheckForm((s) => ({ ...s, amount: e.target.value }))} className="app-input" />
            <button type="submit" disabled={busy} className="app-btn-primary">{isArabic ? "تسجيل شيك" : "Register"}</button>
          </form>

          <section className="app-surface app-section">
            {checks.length === 0 ? (
              <div className="app-empty-state">{isArabic ? "لا توجد شيكات مسجلة." : "No checks registered."}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="app-data-table min-w-[720px]">
                  <thead>
                    <tr>
                      <th>{isArabic ? "الرقم" : "Check #"}</th>
                      <th>{isArabic ? "الاتجاه" : "Direction"}</th>
                      <th>{isArabic ? "تاريخ الاستحقاق" : "Due date"}</th>
                      <th>{isArabic ? "المبلغ" : "Amount"}</th>
                      <th>{isArabic ? "الحالة" : "Status"}</th>
                      <th>{isArabic ? "تغيير الحالة" : "Update status"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {checks.map((c) => (
                      <tr key={c.id}>
                        <td className="app-number font-semibold">{c.check_number}</td>
                        <td>{c.direction}</td>
                        <td className="app-number">{c.due_date}</td>
                        <td className="app-number font-semibold">{money(Number(c.amount_cents) / 100)}</td>
                        <td>{c.status}</td>
                        <td className="flex flex-wrap gap-1.5">
                          {c.status === "pending" && (
                            <>
                              <button type="button" disabled={busy} onClick={() => handleCheckStatus(c.id, "deposited")} className="rounded bg-sky-500/20 px-2 py-0.5 text-xs text-sky-300">{isArabic ? "إيداع" : "Deposit"}</button>
                              <button type="button" disabled={busy} onClick={() => handleCheckStatus(c.id, "cleared")} className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs text-emerald-300">{isArabic ? "تحصيل" : "Clear"}</button>
                              <button type="button" disabled={busy} onClick={() => handleCheckStatus(c.id, "bounced")} className="rounded bg-rose-500/20 px-2 py-0.5 text-xs text-rose-300">{isArabic ? "مرتد" : "Bounce"}</button>
                            </>
                          )}
                          {c.status === "deposited" && (
                            <>
                              <button type="button" disabled={busy} onClick={() => handleCheckStatus(c.id, "cleared")} className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs text-emerald-300">{isArabic ? "تحصيل" : "Clear"}</button>
                              <button type="button" disabled={busy} onClick={() => handleCheckStatus(c.id, "bounced")} className="rounded bg-rose-500/20 px-2 py-0.5 text-xs text-rose-300">{isArabic ? "مرتد" : "Bounce"}</button>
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
      )}

      {activeTab === "expenses" && (
        <div className="grid gap-4">
          <form onSubmit={handleCreateExpense} className="app-surface app-section grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input required placeholder={isArabic ? "الوصف" : "Description"} value={expForm.description} onChange={(e) => setExpForm((s) => ({ ...s, description: e.target.value }))} className="app-input" />
            <input placeholder={isArabic ? "التصنيف" : "Category"} value={expForm.category} onChange={(e) => setExpForm((s) => ({ ...s, category: e.target.value }))} className="app-input" />
            <input required type="number" step="0.01" min="0.01" placeholder={isArabic ? "المبلغ" : "Amount"} value={expForm.amount} onChange={(e) => setExpForm((s) => ({ ...s, amount: e.target.value }))} className="app-input" />
            <button type="submit" disabled={busy} className="app-btn-primary">{isArabic ? "حفظ مصروف" : "Add expense"}</button>
          </form>

          <section className="app-surface app-section">
            {expenses.length === 0 ? (
              <div className="app-empty-state">{isArabic ? "لا توجد مصروفات مسجلة." : "No expenses recorded."}</div>
            ) : (
              <table className="app-data-table min-w-[640px]">
                <thead>
                  <tr>
                    <th>{isArabic ? "الرقم" : "Expense #"}</th>
                    <th>{isArabic ? "الوصف" : "Description"}</th>
                    <th>{isArabic ? "المبلغ" : "Amount"}</th>
                    <th>{isArabic ? "الحالة" : "Status"}</th>
                    <th>{isArabic ? "إجراء" : "Action"}</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((ex) => (
                    <tr key={ex.id}>
                      <td className="app-number font-semibold">{ex.expense_number}</td>
                      <td>{ex.description}</td>
                      <td className="app-number">{money(Number(ex.amount_cents) / 100)}</td>
                      <td>{ex.status}</td>
                      <td>
                        {ex.status === "draft" && (
                          <button type="button" disabled={busy} onClick={() => handlePostExpense(ex.id)} className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                            <CheckCircle2 size={12} aria-hidden="true" />
                            {isArabic ? "ترحيل" : "Post"}
                          </button>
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

      {activeTab === "subledgers" && (
        <div className="grid gap-4">
          <div className="app-surface app-section flex flex-wrap items-center gap-3">
            <select value={partyType} onChange={(e) => { setPartyType(e.target.value); setPartyId(""); setStatement(null); }} className="app-input max-w-[180px]">
              <option value="customer">{isArabic ? "عميل" : "Customer"}</option>
              <option value="supplier">{isArabic ? "مورد" : "Supplier"}</option>
            </select>
            <select value={partyId} onChange={(e) => setPartyId(e.target.value)} className="app-input max-w-xs">
              <option value="">{isArabic ? "اختر الطرف" : "Select party"}</option>
              {partyOptions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button type="button" disabled={!partyId || busy} onClick={loadStatement} className="app-btn-primary">
              {isArabic ? "عرض كشف الحساب" : "Load statement"}
            </button>
          </div>

          {partyId && (
            <form onSubmit={handleSubledgerEntry} className="app-surface app-section grid grid-cols-1 gap-3 sm:grid-cols-5">
              <select value={entryForm.entry_type} onChange={(e) => setEntryForm((s) => ({ ...s, entry_type: e.target.value }))} className="app-input">
                <option value="invoice">{isArabic ? "فاتورة" : "Invoice"}</option>
                <option value="receipt">{isArabic ? "تحصيل" : "Receipt"}</option>
                <option value="payment">{isArabic ? "سداد" : "Payment"}</option>
                <option value="opening_balance">{isArabic ? "رصيد افتتاحي" : "Opening balance"}</option>
              </select>
              <input type="number" step="0.01" min="0" placeholder={isArabic ? "مدين" : "Debit"} value={entryForm.debit} onChange={(e) => setEntryForm((s) => ({ ...s, debit: e.target.value }))} className="app-input" />
              <input type="number" step="0.01" min="0" placeholder={isArabic ? "دائن" : "Credit"} value={entryForm.credit} onChange={(e) => setEntryForm((s) => ({ ...s, credit: e.target.value }))} className="app-input" />
              <input placeholder={isArabic ? "بيان" : "Description"} value={entryForm.description} onChange={(e) => setEntryForm((s) => ({ ...s, description: e.target.value }))} className="app-input" />
              <button type="submit" disabled={busy} className="app-btn-primary">{isArabic ? "تسجيل حركة" : "Add entry"}</button>
            </form>
          )}

          {statement && (
            <section className="app-surface app-section space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="app-section-title">{isArabic ? "كشف الحساب" : "Account statement"}</h2>
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold app-number">
                  {isArabic ? `الرصيد الحالي: ${money(Number(statement.balance_cents || 0) / 100)}` : `Balance: ${money(Number(statement.balance_cents || 0) / 100)}`}
                </span>
              </div>
              {!statement.entries?.length ? (
                <div className="app-empty-state">{isArabic ? "لا توجد حركات مسجلة لهذا الطرف." : "No ledger entries for this party."}</div>
              ) : (
                <table className="app-data-table min-w-[640px]">
                  <thead>
                    <tr>
                      <th>{isArabic ? "التاريخ" : "Date"}</th>
                      <th>{isArabic ? "النوع" : "Type"}</th>
                      <th>{isArabic ? "مدين" : "Debit"}</th>
                      <th>{isArabic ? "دائن" : "Credit"}</th>
                      <th>{isArabic ? "الرصيد" : "Running"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {statement.entries.map((row) => (
                      <tr key={row.id}>
                        <td className="app-number">{row.entry_date}</td>
                        <td>{row.entry_type}</td>
                        <td className="app-number">{money(Number(row.debit_cents) / 100)}</td>
                        <td className="app-number">{money(Number(row.credit_cents) / 100)}</td>
                        <td className="app-number font-semibold">{money(Number(row.running_balance_cents) / 100)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
