import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Landmark,
  Plus,
  RefreshCw,
  ArrowLeftRight,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Layers
} from "lucide-react";

import api from "../api";
import { useToast } from "../context/ToastContext";
import { isAdmin } from "../utils/permissions";
import { money } from "../utils/money";
import { num } from "../utils/numbers";
import PageHeader from "./ui/PageHeader";
import { ACCOUNT_TYPES, computeJournalTotals, emptyLine } from "./accountingWorkspace/constants";

export default function AccountingWorkspace({ user, language = "ar", branchId = null }) {
  const isArabic = language === "ar" || (typeof document !== "undefined" && document.documentElement.dir === "rtl");
  const canWrite = isAdmin(user?.role);
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState("coa");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [accounts, setAccounts] = useState([]);
  const [journals, setJournals] = useState([]);
  const [treasuryAccounts, setTreasuryAccounts] = useState([]);
  const [treasuryMovements, setTreasuryMovements] = useState([]);

  // COA form
  const [accForm, setAccForm] = useState({
    code: "",
    name_ar: "",
    name_en: "",
    account_type: "expense",
    allow_manual_posting: true
  });

  // Journal form
  const today = new Date().toISOString().slice(0, 10);
  const [jeForm, setJeForm] = useState({
    entry_date: today,
    description: "",
    reference: "",
    lines: [emptyLine(), emptyLine()]
  });

  // Treasury account form
  const [trForm, setTrForm] = useState({
    code: "",
    name_ar: "",
    name_en: "",
    kind: "cashbox",
    bank_name: "",
    account_number: ""
  });

  // Treasury movement form
  const [mvForm, setMvForm] = useState({
    treasury_account_id: "",
    movement_type: "receipt",
    counter_account_id: "",
    amount: "",
    entry_date: today,
    note: ""
  });

  // Treasury transfer form
  const [txForm, setTxForm] = useState({
    from_account_id: "",
    to_account_id: "",
    amount: "",
    entry_date: today,
    note: ""
  });

  // Ledger state
  const [ledgerFilters, setLedgerFilters] = useState({ accountId: "", from: "", to: "" });
  const [ledgerData, setLedgerData] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [accRes, jeRes, trAccRes, trMvRes] = await Promise.all([
        api.get("/accounting/accounts"),
        api.get("/accounting/journals"),
        api.get("/treasury/accounts"),
        api.get("/treasury/movements")
      ]);
      setAccounts(Array.isArray(accRes?.data?.data) ? accRes.data.data : []);
      setJournals(Array.isArray(jeRes?.data?.data) ? jeRes.data.data : []);
      setTreasuryAccounts(Array.isArray(trAccRes?.data?.data) ? trAccRes.data.data : []);
      setTreasuryMovements(Array.isArray(trMvRes?.data?.data) ? trMvRes.data.data : []);
    } catch (err) {
      showToast?.(
        err?.response?.data?.message || (isArabic ? "تعذر تحميل بيانات المحاسبة والخزينة" : "Failed to load accounting data"),
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [isArabic, showToast]);

  useEffect(() => {
    loadAll();
  }, [branchId, loadAll]);

  const postableAccounts = useMemo(
    () => accounts.filter((a) => Number(a.is_active) === 1 && Number(a.allow_manual_posting) === 1),
    [accounts]
  );

  const jeTotals = useMemo(
    () => computeJournalTotals(jeForm.lines),
    [jeForm.lines]
  );

  async function handleCreateAccount(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/accounting/accounts", {
        ...accForm,
        allow_manual_posting: accForm.allow_manual_posting
      });
      setAccForm({ code: "", name_ar: "", name_en: "", account_type: "expense", allow_manual_posting: true });
      showToast?.(isArabic ? "تم إنشاء الحساب بنجاح" : "Account created", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر إنشاء الحساب" : "Failed to create account"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleAccount(acc) {
    setBusy(true);
    try {
      await api.put(`/accounting/accounts/${acc.id}`, { is_active: Number(acc.is_active) === 1 ? 0 : 1 });
      showToast?.(isArabic ? "تم تحديث حالة الحساب" : "Account status updated", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تحديث الحساب" : "Failed to update account"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateJournal(e) {
    e.preventDefault();
    if (!jeTotals.balanced) {
      showToast?.(isArabic ? "يجب أن يتساوى إجمالي المدين مع الدائن" : "Total debits must equal total credits", "error");
      return;
    }
    setBusy(true);
    try {
      const lines = jeForm.lines
        .filter((l) => l.account_id && (Number(l.debit) > 0 || Number(l.credit) > 0))
        .map((l) => ({
          account_id: Number(l.account_id),
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
          line_memo: l.line_memo
        }));
      await api.post("/accounting/journals", {
        entry_date: jeForm.entry_date,
        description: jeForm.description,
        reference: jeForm.reference,
        lines
      });
      setJeForm({ entry_date: today, description: "", reference: "", lines: [emptyLine(), emptyLine()] });
      showToast?.(isArabic ? "تم حفظ مسودة القيد اليومي" : "Journal draft created", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر إنشاء القيد" : "Failed to create journal"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handlePostJournal(id) {
    setBusy(true);
    try {
      await api.post(`/accounting/journals/${id}/post`);
      showToast?.(isArabic ? "تم ترحيل القيد بنجاح" : "Journal entry posted", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر ترحيل القيد" : "Failed to post journal"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleReverseJournal(id) {
    setBusy(true);
    try {
      await api.post(`/accounting/journals/${id}/reverse`, { reason: "Reversed from Accounting UI" });
      showToast?.(isArabic ? "تم عكس القيد بقيد عكسي" : "Journal entry reversed", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر عكس القيد" : "Failed to reverse journal"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateTreasuryAccount(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/treasury/accounts", trForm);
      setTrForm({ code: "", name_ar: "", name_en: "", kind: "cashbox", bank_name: "", account_number: "" });
      showToast?.(isArabic ? "تم إنشاء الحساب المالي" : "Treasury account created", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر إنشاء الخزنة/البنك" : "Failed to create treasury account"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateMovement(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/treasury/movements", {
        ...mvForm,
        treasury_account_id: Number(mvForm.treasury_account_id),
        counter_account_id: Number(mvForm.counter_account_id),
        amount: Number(mvForm.amount)
      });
      setMvForm({ treasury_account_id: "", movement_type: "receipt", counter_account_id: "", amount: "", entry_date: today, note: "" });
      showToast?.(isArabic ? "تم تسجيل الحركة وترحيل القيد المحاسبي" : "Movement recorded and posted to GL", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تسجيل الحركة" : "Failed to record movement"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleTransfer(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/treasury/transfers", {
        from_account_id: Number(txForm.from_account_id),
        to_account_id: Number(txForm.to_account_id),
        amount: Number(txForm.amount),
        entry_date: txForm.entry_date,
        note: txForm.note
      });
      setTxForm({ from_account_id: "", to_account_id: "", amount: "", entry_date: today, note: "" });
      showToast?.(isArabic ? "تم التحويل وترحيل القيد بنجاح" : "Transfer completed and posted to GL", "success");
      await loadAll();
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر التحويل" : "Failed to complete transfer"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleLoadLedger(e) {
    e?.preventDefault();
    setBusy(true);
    try {
      const params = {};
      if (ledgerFilters.accountId) params.accountId = ledgerFilters.accountId;
      if (ledgerFilters.from) params.from = ledgerFilters.from;
      if (ledgerFilters.to) params.to = ledgerFilters.to;
      const res = await api.get("/accounting/ledger", { params });
      setLedgerData(res?.data?.data || null);
    } catch (err) {
      showToast?.(err?.response?.data?.message || (isArabic ? "تعذر تحميل دفتر الأستاذ" : "Failed to load ledger"), "error");
    } finally {
      setBusy(false);
    }
  }

  const tabs = [
    { key: "coa", label: isArabic ? "دليل الحسابات" : "Chart of Accounts", icon: Layers },
    { key: "journals", label: isArabic ? "القيود اليومية" : "Journal Entries", icon: BookOpen },
    { key: "treasury", label: isArabic ? "الخزينة والبنوك" : "Treasury & Banks", icon: Landmark },
    { key: "ledger", label: isArabic ? "دفتر الأستاذ" : "General Ledger", icon: ArrowLeftRight }
  ];

  const statusBadge = (status) => {
    const map = {
      draft: "bg-amber-500/15 text-amber-300 border-amber-400/30",
      posted: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
      reversed: "bg-rose-500/15 text-rose-300 border-rose-400/30"
    };
    const label = isArabic
      ? { draft: "مسودة", posted: "مرحّل", reversed: "معكوس" }[status] || status
      : status;
    return (
      <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${map[status] || "border-white/15"}`}>
        {label}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={isArabic ? "المحاسبة والخزينة" : "Accounting & Treasury"}
        description={
          isArabic
            ? "دليل الحسابات، القيود المزدوجة، الخزن والبنوك، ودفتر الأستاذ العام على أساس الاستحقاق (EGP)"
            : "Chart of accounts, double-entry journals, cashboxes & banks, and accrual-basis general ledger (EGP)"
        }
        actions={
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 text-xs font-semibold hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            {isArabic ? "تحديث" : "Refresh"}
          </button>
        }
      />

      <div className="cb-filter-tabs" role="tablist" aria-label={isArabic ? "أقسام المحاسبة" : "Accounting sections"}>
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.key)}
              className={active ? "cb-filter-tab is-active" : "cb-filter-tab"}
            >
              <Icon size={14} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "coa" && (
        <div className="grid gap-4">
          {canWrite && (
            <form onSubmit={handleCreateAccount} className="app-surface app-section space-y-3">
              <h2 className="app-section-title">{isArabic ? "إضافة حساب جديد" : "Add account"}</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <input
                  required
                  placeholder={isArabic ? "الكود (مثل 5600)" : "Code (e.g. 5600)"}
                  value={accForm.code}
                  onChange={(e) => setAccForm((s) => ({ ...s, code: e.target.value }))}
                  className="app-input"
                />
                <input
                  required
                  placeholder={isArabic ? "الاسم بالعربية" : "Arabic name"}
                  value={accForm.name_ar}
                  onChange={(e) => setAccForm((s) => ({ ...s, name_ar: e.target.value }))}
                  className="app-input"
                />
                <input
                  required
                  placeholder={isArabic ? "الاسم بالإنجليزية" : "English name"}
                  value={accForm.name_en}
                  onChange={(e) => setAccForm((s) => ({ ...s, name_en: e.target.value }))}
                  className="app-input"
                />
                <select
                  value={accForm.account_type}
                  onChange={(e) => setAccForm((s) => ({ ...s, account_type: e.target.value }))}
                  className="app-input"
                >
                  {ACCOUNT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{isArabic ? t.ar : t.en}</option>
                  ))}
                </select>
                <button type="submit" disabled={busy} className="app-btn-primary inline-flex items-center justify-center gap-1.5">
                  <Plus size={15} aria-hidden="true" />
                  {isArabic ? "إضافة" : "Add"}
                </button>
              </div>
            </form>
          )}

          <section className="app-surface app-section">
            <div className="overflow-x-auto">
              <table className="app-data-table min-w-[680px]">
                <thead>
                  <tr>
                    <th>{isArabic ? "الكود" : "Code"}</th>
                    <th>{isArabic ? "الاسم" : "Name"}</th>
                    <th>{isArabic ? "النوع" : "Type"}</th>
                    <th>{isArabic ? "الطبيعة" : "Normal balance"}</th>
                    <th>{isArabic ? "الحالة" : "Status"}</th>
                    {canWrite && <th>{isArabic ? "إجراء" : "Action"}</th>}
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((acc) => (
                    <tr key={acc.id}>
                      <td className="app-number font-semibold">{acc.code}</td>
                      <td>{isArabic ? acc.name_ar : acc.name_en}</td>
                      <td>
                        <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold capitalize">
                          {acc.account_type}
                        </span>
                      </td>
                      <td>
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          String(acc.normal_balance).toLowerCase() === "debit"
                            ? "bg-sky-500/15 text-sky-400"
                            : "bg-emerald-500/15 text-emerald-400"
                        }`}>
                          {acc.normal_balance}
                        </span>
                      </td>
                      <td>{Number(acc.is_active) === 1 ? (isArabic ? "نشط" : "Active") : (isArabic ? "موقوف" : "Inactive")}</td>
                      {canWrite && (
                        <td>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleAccount(acc)}
                            className="rounded-lg border border-white/15 px-2.5 py-1 text-xs hover:bg-white/10"
                          >
                            {Number(acc.is_active) === 1 ? (isArabic ? "إيقاف" : "Disable") : (isArabic ? "تفعيل" : "Enable")}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === "journals" && (
        <div className="grid gap-4">
          {canWrite && (
            <form onSubmit={handleCreateJournal} className="app-surface app-section space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="app-section-title">{isArabic ? "قيد يومية يدوي جديد" : "New manual journal entry"}</h2>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${jeTotals.balanced ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>
                  {isArabic ? `مدين: ${money(jeTotals.debit)} | دائن: ${money(jeTotals.credit)}` : `Dr: ${money(jeTotals.debit)} | Cr: ${money(jeTotals.credit)}`}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="date"
                  required
                  value={jeForm.entry_date}
                  onChange={(e) => setJeForm((s) => ({ ...s, entry_date: e.target.value }))}
                  className="app-input"
                />
                <input
                  required
                  placeholder={isArabic ? "البيان / الوصف" : "Description"}
                  value={jeForm.description}
                  onChange={(e) => setJeForm((s) => ({ ...s, description: e.target.value }))}
                  className="app-input sm:col-span-2"
                />
              </div>

              <div className="space-y-2">
                {jeForm.lines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <select
                      required
                      value={line.account_id}
                      onChange={(e) =>
                        setJeForm((s) => ({
                          ...s,
                          lines: s.lines.map((l, i) => (i === idx ? { ...l, account_id: e.target.value } : l))
                        }))
                      }
                      className="app-input sm:col-span-4"
                    >
                      <option value="">{isArabic ? "اختر الحساب" : "Select account"}</option>
                      {postableAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {isArabic ? a.name_ar : a.name_en}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder={isArabic ? "مدين" : "Debit"}
                      value={line.debit}
                      onChange={(e) =>
                        setJeForm((s) => ({
                          ...s,
                          lines: s.lines.map((l, i) => (i === idx ? { ...l, debit: e.target.value, credit: "" } : l))
                        }))
                      }
                      className="app-input sm:col-span-2"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder={isArabic ? "دائن" : "Credit"}
                      value={line.credit}
                      onChange={(e) =>
                        setJeForm((s) => ({
                          ...s,
                          lines: s.lines.map((l, i) => (i === idx ? { ...l, credit: e.target.value, debit: "" } : l))
                        }))
                      }
                      className="app-input sm:col-span-2"
                    />
                    <input
                      placeholder={isArabic ? "ملاحظة السطر" : "Line memo"}
                      value={line.line_memo}
                      onChange={(e) =>
                        setJeForm((s) => ({
                          ...s,
                          lines: s.lines.map((l, i) => (i === idx ? { ...l, line_memo: e.target.value } : l))
                        }))
                      }
                      className="app-input sm:col-span-3"
                    />
                    <button
                      type="button"
                      disabled={jeForm.lines.length <= 2}
                      onClick={() => setJeForm((s) => ({ ...s, lines: s.lines.filter((_, i) => i !== idx) }))}
                      className="inline-flex h-10 items-center justify-center rounded-xl border border-white/10 hover:bg-rose-500/20 disabled:opacity-40 sm:col-span-1"
                      aria-label={isArabic ? "حذف السطر" : "Remove line"}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setJeForm((s) => ({ ...s, lines: [...s.lines, emptyLine()] }))}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-3 text-xs font-semibold hover:bg-white/10"
                >
                  <Plus size={14} aria-hidden="true" />
                  {isArabic ? "سطر إضافي" : "Add line"}
                </button>
                <button type="submit" disabled={busy || !jeTotals.balanced} className="app-btn-primary">
                  {isArabic ? "حفظ مسودة القيد" : "Save draft entry"}
                </button>
              </div>
            </form>
          )}

          <section className="app-surface app-section">
            {journals.length === 0 ? (
              <div className="app-empty-state">{isArabic ? "لا توجد قيود يومية مسجلة بعد." : "No journal entries recorded yet."}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="app-data-table min-w-[720px]">
                  <thead>
                    <tr>
                      <th>{isArabic ? "رقم القيد" : "Entry #"}</th>
                      <th>{isArabic ? "التاريخ" : "Date"}</th>
                      <th>{isArabic ? "الوصف" : "Description"}</th>
                      <th>{isArabic ? "الإجمالي" : "Total"}</th>
                      <th>{isArabic ? "الحالة" : "Status"}</th>
                      {canWrite && <th>{isArabic ? "إجراءات" : "Actions"}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {journals.map((je) => (
                      <tr key={je.id}>
                        <td className="app-number font-semibold">{je.entry_number}</td>
                        <td className="app-number">{je.entry_date}</td>
                        <td>{je.description}</td>
                        <td className="app-number">{money(num(je.total_debit))}</td>
                        <td>{statusBadge(je.status)}</td>
                        {canWrite && (
                          <td className="flex gap-2">
                            {je.status === "draft" && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handlePostJournal(je.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
                              >
                                <CheckCircle2 size={13} aria-hidden="true" />
                                {isArabic ? "ترحيل" : "Post"}
                              </button>
                            )}
                            {je.status === "posted" && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleReverseJournal(je.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-500/30"
                              >
                                <RotateCcw size={13} aria-hidden="true" />
                                {isArabic ? "عكس" : "Reverse"}
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === "treasury" && (
        <div className="grid gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {treasuryAccounts.map((acc) => (
              <div key={acc.id} className="app-surface p-4">
                <p className="text-xs text-slate-400">
                  {acc.kind === "bank" ? (isArabic ? "حساب بنكي" : "Bank") : (isArabic ? "خزنة" : "Cashbox")} · {acc.code}
                </p>
                <p className="mt-1 font-semibold">{isArabic ? acc.name_ar : acc.name_en}</p>
                <p className="mt-2 text-2xl font-bold app-number">{money(num(acc.balance))}</p>
              </div>
            ))}
          </div>

          {canWrite && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <form onSubmit={handleCreateTreasuryAccount} className="app-surface app-section space-y-2.5">
                <h2 className="app-section-title">{isArabic ? "إنشاء خزنة / بنك" : "New cashbox / bank"}</h2>
                <input required placeholder={isArabic ? "الكود" : "Code"} value={trForm.code} onChange={(e) => setTrForm((s) => ({ ...s, code: e.target.value }))} className="app-input" />
                <input required placeholder={isArabic ? "الاسم بالعربية" : "Arabic name"} value={trForm.name_ar} onChange={(e) => setTrForm((s) => ({ ...s, name_ar: e.target.value }))} className="app-input" />
                <input required placeholder={isArabic ? "الاسم بالإنجليزية" : "English name"} value={trForm.name_en} onChange={(e) => setTrForm((s) => ({ ...s, name_en: e.target.value }))} className="app-input" />
                <select value={trForm.kind} onChange={(e) => setTrForm((s) => ({ ...s, kind: e.target.value }))} className="app-input">
                  <option value="cashbox">{isArabic ? "خزنة نقدية" : "Cashbox"}</option>
                  <option value="bank">{isArabic ? "حساب بنكي" : "Bank"}</option>
                </select>
                <button type="submit" disabled={busy} className="app-btn-primary w-full">{isArabic ? "حفظ" : "Create"}</button>
              </form>

              <form onSubmit={handleCreateMovement} className="app-surface app-section space-y-2.5">
                <h2 className="app-section-title">{isArabic ? "سند قبض / صرف" : "Receipt / Payment"}</h2>
                <select required value={mvForm.treasury_account_id} onChange={(e) => setMvForm((s) => ({ ...s, treasury_account_id: e.target.value }))} className="app-input">
                  <option value="">{isArabic ? "اختر الخزنة/البنك" : "Select treasury"}</option>
                  {treasuryAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {isArabic ? a.name_ar : a.name_en}</option>)}
                </select>
                <select value={mvForm.movement_type} onChange={(e) => setMvForm((s) => ({ ...s, movement_type: e.target.value }))} className="app-input">
                  <option value="receipt">{isArabic ? "قبض (إيداع)" : "Receipt"}</option>
                  <option value="payment">{isArabic ? "صرف (سحب)" : "Payment"}</option>
                </select>
                <select required value={mvForm.counter_account_id} onChange={(e) => setMvForm((s) => ({ ...s, counter_account_id: e.target.value }))} className="app-input">
                  <option value="">{isArabic ? "الحساب المقابل (GL)" : "Counter GL account"}</option>
                  {postableAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {isArabic ? a.name_ar : a.name_en}</option>)}
                </select>
                <input required type="number" step="0.01" min="0.01" placeholder={isArabic ? "المبلغ" : "Amount"} value={mvForm.amount} onChange={(e) => setMvForm((s) => ({ ...s, amount: e.target.value }))} className="app-input" />
                <button type="submit" disabled={busy} className="app-btn-primary w-full">{isArabic ? "تسجيل الحركة" : "Post movement"}</button>
              </form>

              <form onSubmit={handleTransfer} className="app-surface app-section space-y-2.5">
                <h2 className="app-section-title">{isArabic ? "تحويل بين الخزن/البنوك" : "Treasury transfer"}</h2>
                <select required value={txForm.from_account_id} onChange={(e) => setTxForm((s) => ({ ...s, from_account_id: e.target.value }))} className="app-input">
                  <option value="">{isArabic ? "من" : "From"}</option>
                  {treasuryAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {isArabic ? a.name_ar : a.name_en}</option>)}
                </select>
                <select required value={txForm.to_account_id} onChange={(e) => setTxForm((s) => ({ ...s, to_account_id: e.target.value }))} className="app-input">
                  <option value="">{isArabic ? "إلى" : "To"}</option>
                  {treasuryAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {isArabic ? a.name_ar : a.name_en}</option>)}
                </select>
                <input required type="number" step="0.01" min="0.01" placeholder={isArabic ? "المبلغ" : "Amount"} value={txForm.amount} onChange={(e) => setTxForm((s) => ({ ...s, amount: e.target.value }))} className="app-input" />
                <input placeholder={isArabic ? "ملاحظة" : "Note"} value={txForm.note} onChange={(e) => setTxForm((s) => ({ ...s, note: e.target.value }))} className="app-input" />
                <button type="submit" disabled={busy} className="app-btn-primary w-full">{isArabic ? "تنفيذ التحويل" : "Transfer"}</button>
              </form>
            </div>
          )}

          <section className="app-surface app-section">
            <h2 className="app-section-title mb-3">{isArabic ? "سجل الحركات" : "Movement history"}</h2>
            {treasuryMovements.length === 0 ? (
              <div className="app-empty-state">{isArabic ? "لا توجد حركات خزينة بعد." : "No treasury movements yet."}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="app-data-table min-w-[720px]">
                  <thead>
                    <tr>
                      <th>{isArabic ? "التاريخ" : "Date"}</th>
                      <th>{isArabic ? "الحساب" : "Account"}</th>
                      <th>{isArabic ? "النوع" : "Type"}</th>
                      <th>{isArabic ? "المبلغ" : "Amount"}</th>
                      <th>{isArabic ? "الرصيد بعد" : "Balance after"}</th>
                      <th>{isArabic ? "القيد" : "Journal #"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {treasuryMovements.map((m) => (
                      <tr key={m.id}>
                        <td className="app-number">{m.entry_date}</td>
                        <td>{isArabic ? m.treasury_name_ar : m.treasury_name_en}</td>
                        <td>{m.movement_type}</td>
                        <td className="app-number font-semibold">{money(num(m.amount))}</td>
                        <td className="app-number">{money(num(m.balance_after))}</td>
                        <td className="app-number">{m.journal_entry_number || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === "ledger" && (
        <div className="grid gap-4">
          <form onSubmit={handleLoadLedger} className="app-surface app-section grid grid-cols-1 gap-3 sm:grid-cols-4">
            <select value={ledgerFilters.accountId} onChange={(e) => setLedgerFilters((s) => ({ ...s, accountId: e.target.value }))} className="app-input">
              <option value="">{isArabic ? "كل الحسابات" : "All accounts"}</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {isArabic ? a.name_ar : a.name_en}</option>)}
            </select>
            <input type="date" value={ledgerFilters.from} onChange={(e) => setLedgerFilters((s) => ({ ...s, from: e.target.value }))} className="app-input" />
            <input type="date" value={ledgerFilters.to} onChange={(e) => setLedgerFilters((s) => ({ ...s, to: e.target.value }))} className="app-input" />
            <button type="submit" disabled={busy} className="app-btn-primary">{isArabic ? "عرض دفتر الأستاذ" : "Load ledger"}</button>
          </form>

          <section className="app-surface app-section">
            {!ledgerData?.lines?.length ? (
              <div className="app-empty-state">{isArabic ? "اختر الفلاتر واضغط عرض دفتر الأستاذ." : "Select filters and click Load ledger."}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="app-data-table min-w-[720px]">
                  <thead>
                    <tr>
                      <th>{isArabic ? "التاريخ" : "Date"}</th>
                      <th>{isArabic ? "القيد" : "Entry #"}</th>
                      <th>{isArabic ? "الحساب" : "Account"}</th>
                      <th>{isArabic ? "مدين" : "Debit"}</th>
                      <th>{isArabic ? "دائن" : "Credit"}</th>
                      <th>{isArabic ? "الرصيد التراكمي" : "Running balance"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledgerData.lines.map((row, i) => (
                      <tr key={i}>
                        <td className="app-number">{row.entry_date}</td>
                        <td className="app-number">{row.entry_number}</td>
                        <td>{row.account_code} — {isArabic ? row.account_name_ar : row.account_name_en}</td>
                        <td className="app-number">{money(num(row.debit))}</td>
                        <td className="app-number">{money(num(row.credit))}</td>
                        <td className="app-number font-semibold">{money(num(row.running_balance))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
