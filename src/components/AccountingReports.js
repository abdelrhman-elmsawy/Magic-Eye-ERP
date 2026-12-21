import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Scale, TrendingUp, Landmark, BookOpen } from "lucide-react";

import api from "../api";
import { money } from "../utils/money";
import { num } from "../utils/numbers";

export default function AccountingReports({ branchId = null }) {
  const isArabic = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  const [activeTab, setActiveTab] = useState("trial_balance");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [trialBalance, setTrialBalance] = useState(null);
  const [incomeStatement, setIncomeStatement] = useState(null);
  const [balanceSheet, setBalanceSheet] = useState(null);
  const [treasuryAccounts, setTreasuryAccounts] = useState([]);

  const loadStatements = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [tbRes, isRes, bsRes, trRes] = await Promise.all([
        api.get("/accounting/trial-balance"),
        api.get("/accounting/income-statement"),
        api.get("/accounting/balance-sheet"),
        api.get("/treasury/accounts")
      ]);
      setTrialBalance(tbRes?.data?.data || null);
      setIncomeStatement(isRes?.data?.data || null);
      setBalanceSheet(bsRes?.data?.data || null);
      setTreasuryAccounts(Array.isArray(trRes?.data?.data) ? trRes.data.data : []);
    } catch {
      setError(
        isArabic
          ? "تعذر تحميل القوائم المالية وأرصدة الخزينة. تحقق من الصلاحيات أو أعد المحاولة."
          : "Could not load financial statements and treasury balances. Check permissions or retry."
      );
    } finally {
      setLoading(false);
    }
  }, [isArabic]);

  useEffect(() => {
    loadStatements();
  }, [branchId, loadStatements]);

  const tabs = [
    { key: "trial_balance", label: isArabic ? "ميزان المراجعة" : "Trial balance", icon: Scale },
    { key: "income_statement", label: isArabic ? "قائمة الدخل" : "Income statement", icon: TrendingUp },
    { key: "balance_sheet", label: isArabic ? "المركز المالي" : "Balance sheet", icon: BookOpen },
    { key: "treasury", label: isArabic ? "الخزينة والبنوك" : "Cashboxes & banks", icon: Landmark }
  ];

  return (
    <section className="app-surface app-section" aria-labelledby="accounting-reports-heading">
      <div className="app-section-heading flex-wrap">
        <div>
          <h2 id="accounting-reports-heading" className="app-section-title">
            {isArabic ? "القوائم المالية وأرصدة الخزينة" : "Financial statements & treasury"}
          </h2>
          <p className="app-section-description">
            {isArabic
              ? "مبنية فقط على القيود اليومية المرحّلة على أساس الاستحقاق (العملة: EGP)"
              : "Derived strictly from posted accrual-basis journal entries (currency: EGP)"}
          </p>
        </div>
        <button
          type="button"
          onClick={loadStatements}
          disabled={loading}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 text-xs font-semibold hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
          {isArabic ? "تحديث" : "Refresh"}
        </button>
      </div>

      <div
        className="cb-filter-tabs"
        role="tablist"
        aria-label={isArabic ? "التقارير المحاسبية" : "Accounting reports"}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={isActive ? "cb-filter-tab is-active" : "cb-filter-tab"}
            >
              <Icon size={14} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {error ? (
        <div className="app-empty-state" role="alert">{error}</div>
      ) : loading ? (
        <div className="app-empty-state">
          {isArabic ? "جارٍ تحميل القوائم المالية..." : "Loading financial statements…"}
        </div>
      ) : activeTab === "trial_balance" ? (
        !trialBalance?.accounts?.length ? (
          <div className="app-empty-state">
            {isArabic ? "لا توجد قيود يومية مرحّلة بعد لهذا الفرع." : "No posted journal entries yet for this branch."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="app-data-table min-w-[620px]">
              <thead>
                <tr>
                  <th>{isArabic ? "الكود" : "Code"}</th>
                  <th>{isArabic ? "الحساب" : "Account"}</th>
                  <th>{isArabic ? "مدين" : "Debit"}</th>
                  <th>{isArabic ? "دائن" : "Credit"}</th>
                </tr>
              </thead>
              <tbody>
                {trialBalance.accounts.map((row) => (
                  <tr key={row.account_id}>
                    <td className="app-number font-semibold">{row.code}</td>
                    <td>{isArabic ? row.name_ar : row.name_en}</td>
                    <td className="app-number">{money(num(row.debit))}</td>
                    <td className="app-number">{money(num(row.credit))}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold">
                  <td colSpan={2}>{isArabic ? "الإجمالي" : "Totals"}</td>
                  <td className="app-number">{money(num(trialBalance.total_debit))}</td>
                  <td className="app-number">{money(num(trialBalance.total_credit))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )
      ) : activeTab === "income_statement" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-slate-400">{isArabic ? "إجمالي الإيرادات" : "Total revenue"}</p>
            <p className="mt-1 text-2xl font-bold app-number">{money(num(incomeStatement?.total_revenue))}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-slate-400">{isArabic ? "إجمالي المصروفات" : "Total expenses"}</p>
            <p className="mt-1 text-2xl font-bold app-number">{money(num(incomeStatement?.total_expense))}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-slate-400">{isArabic ? "صافي الربح / الخسارة" : "Net income"}</p>
            <p className="mt-1 text-2xl font-bold app-number">{money(num(incomeStatement?.net_income))}</p>
          </div>
        </div>
      ) : activeTab === "balance_sheet" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-slate-400">{isArabic ? "إجمالي الأصول" : "Total assets"}</p>
            <p className="mt-1 text-2xl font-bold app-number">{money(num(balanceSheet?.total_assets))}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-slate-400">{isArabic ? "إجمالي الالتزامات" : "Total liabilities"}</p>
            <p className="mt-1 text-2xl font-bold app-number">{money(num(balanceSheet?.total_liabilities))}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-slate-400">{isArabic ? "حقوق الملكية + الأرباح الحالية" : "Equity + current earnings"}</p>
            <p className="mt-1 text-2xl font-bold app-number">{money(num(balanceSheet?.total_equity_with_earnings))}</p>
          </div>
        </div>
      ) : treasuryAccounts.length === 0 ? (
        <div className="app-empty-state">
          {isArabic ? "لا توجد خزن أو حسابات بنكية مسجلة لهذا الفرع بعد." : "No cashboxes or bank accounts registered for this branch yet."}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {treasuryAccounts.map((acc) => (
            <div key={acc.id} className="rounded-xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs text-slate-400">
                {acc.kind === "bank" ? (isArabic ? "حساب بنكي" : "Bank") : (isArabic ? "خزنة" : "Cashbox")} · {acc.code}
              </p>
              <p className="mt-1 font-semibold">{isArabic ? acc.name_ar : acc.name_en}</p>
              <p className="mt-2 text-xl font-bold app-number">{money(num(acc.balance))}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
