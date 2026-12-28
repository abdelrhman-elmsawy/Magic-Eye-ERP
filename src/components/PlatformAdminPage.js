import { useState } from "react";
import { Shield, Users, TrendingUp, CheckCircle2, Ban, RefreshCw } from "lucide-react";
import api from "../api";
import PageHeader from "./ui/PageHeader";

function moneyLabel(cents, currency) {
  return `${(Number(cents || 0) / 100).toLocaleString("en-US")} ${currency}`;
}

export default function PlatformAdminPage({ language = "ar" }) {
  const isAr = language === "ar";
  const [platformToken, setPlatformToken] = useState(
    () => sessionStorage.getItem("platform_admin_token") || ""
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadDashboard(tokenOverride) {
    const activeToken = tokenOverride || platformToken;
    if (!activeToken) return;
    setBusy(true);
    setError("");
    try {
      const res = await api.get("/saas/platform/overview", {
        headers: { Authorization: `Bearer ${activeToken}` },
        _skipAuthLogout: true
      });
      setOverview(res?.data?.data || null);
    } catch (err) {
      setError(err?.response?.data?.message || (isAr ? "تعذر تحميل بيانات المنصة" : "Failed to load platform overview"));
    } finally {
      setBusy(false);
    }
  }

  async function handlePlatformLogin(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await api.post(
        "/saas/platform/login",
        { email: email.trim(), password },
        { _skipAuthLogout: true }
      );
      const token = res?.data?.token;
      if (!token) throw new Error("Missing platform token");
      sessionStorage.setItem("platform_admin_token", token);
      setPlatformToken(token);
      setPassword("");
      await loadDashboard(token);
    } catch (err) {
      setError(err?.response?.data?.message || (isAr ? "بيانات مالك المنصة غير صحيحة" : "Invalid platform admin credentials"));
    } finally {
      setBusy(false);
    }
  }

  async function activateTenant(tenantId, planCode = "business", currency = "EGP") {
    try {
      await api.post(
        `/saas/platform/tenants/${encodeURIComponent(tenantId)}/activate`,
        { planCode, billingCycle: "monthly", currency, paymentMethod: "instapay_manual" },
        { headers: { Authorization: `Bearer ${platformToken}` }, _skipAuthLogout: true }
      );
      await loadDashboard();
    } catch (err) {
      setError(err?.response?.data?.message || "Activation failed");
    }
  }

  async function toggleTenantStatus(tenantId, currentStatus) {
    const nextStatus = currentStatus === "suspended" ? "active" : "suspended";
    try {
      await api.post(
        `/saas/platform/tenants/${encodeURIComponent(tenantId)}/status`,
        { status: nextStatus },
        { headers: { Authorization: `Bearer ${platformToken}` }, _skipAuthLogout: true }
      );
      await loadDashboard();
    } catch (err) {
      setError(err?.response?.data?.message || "Status update failed");
    }
  }

  const metrics = overview?.metrics;

  return (
    <div className="app-page space-y-6">
      <PageHeader
        title={isAr ? "لوحة مالك المنصة (SaaS Super-Admin)" : "Platform Super-Admin Console"}
        description={
          isAr
            ? "متابعة الإيراد الشهري المتكرر (MRR)، إدارة المشتركين، وتفعيل اشتراكات التحويل اليدوي / إنستاباي"
            : "Monitor MRR, inspect subscriber workspaces, and manage manual Instapay/bank activations"
        }
      />

      {error && (
        <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {!overview ? (
        <form onSubmit={handlePlatformLogin} className="app-surface app-section max-w-md space-y-4">
          <div className="flex items-center gap-2 text-indigo-300 font-semibold">
            <Shield size={18} />
            <span>{isAr ? "دخول مالك منصة Magic Eye SaaS" : "Platform Owner Sign-In"}</span>
          </div>
          <input
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="platform-owner@magiceye-erp.com"
            className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 px-4 text-sm"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isAr ? "كلمة المرور" : "Password"}
            className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 px-4 text-sm"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="h-11 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
            >
              {isAr ? "دخول" : "Sign In"}
            </button>
            {platformToken && (
              <button
                type="button"
                onClick={() => loadDashboard()}
                className="h-11 px-4 rounded-2xl bg-white/5 border border-white/10 text-sm"
              >
                {isAr ? "استئناف الجلسة" : "Resume Session"}
              </button>
            )}
          </div>
        </form>
      ) : (
        <>
          <div className="grid sm:grid-cols-4 gap-4">
            <div className="app-surface p-4 rounded-2xl">
              <div className="text-xs text-slate-400 flex items-center gap-1.5"><Users size={14} /> {isAr ? "إجمالي المشتركين" : "Total Tenants"}</div>
              <div className="text-2xl font-bold mt-1">{metrics?.totalTenants || 0}</div>
            </div>
            <div className="app-surface p-4 rounded-2xl">
              <div className="text-xs text-slate-400">{isAr ? "نشط / تجريبي" : "Active / Trial"}</div>
              <div className="text-2xl font-bold mt-1 text-emerald-400">
                {metrics?.activeCount || 0} / {metrics?.trialingCount || 0}
              </div>
            </div>
            <div className="app-surface p-4 rounded-2xl">
              <div className="text-xs text-slate-400 flex items-center gap-1.5"><TrendingUp size={14} /> MRR (EGP)</div>
              <div className="text-2xl font-bold mt-1" dir="ltr">{moneyLabel(metrics?.mrrEgpCents, "EGP")}</div>
            </div>
            <div className="app-surface p-4 rounded-2xl">
              <div className="text-xs text-slate-400 flex items-center gap-1.5"><TrendingUp size={14} /> MRR (USD)</div>
              <div className="text-2xl font-bold mt-1" dir="ltr">{moneyLabel(metrics?.mrrUsdCents, "USD")}</div>
            </div>
          </div>

          <section className="app-surface app-section space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="app-section-title">{isAr ? "الشركات المشتركة" : "Subscriber Workspaces"}</h2>
              <button
                type="button"
                onClick={() => loadDashboard()}
                className="h-9 px-3 rounded-xl bg-white/5 border border-white/10 text-xs flex items-center gap-1.5"
              >
                <RefreshCw size={14} />
                {isAr ? "تحديث" : "Refresh"}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs text-slate-400">
                    <th className="py-2 text-start">{isAr ? "الشركة" : "Company"}</th>
                    <th className="py-2 text-start">Slug</th>
                    <th className="py-2 text-start">{isAr ? "الباقة" : "Plan"}</th>
                    <th className="py-2 text-start">{isAr ? "الحالة" : "Status"}</th>
                    <th className="py-2 text-start">{isAr ? "إجراءات" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {(overview.tenants || []).map((t) => (
                    <tr key={t.id} className="border-b border-white/5">
                      <td className="py-2.5">
                        <div className="font-semibold">{t.company_name}</div>
                        <div className="text-xs text-slate-400" dir="ltr">{t.owner_email}</div>
                      </td>
                      <td className="py-2.5 font-mono text-xs" dir="ltr">{t.slug}</td>
                      <td className="py-2.5">{t.plan_code}</td>
                      <td className="py-2.5">
                        <span className="px-2 py-0.5 rounded-full text-xs bg-white/10">
                          {t.status === "suspended" ? "suspended" : t.effective_status}
                        </span>
                      </td>
                      <td className="py-2.5 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => activateTenant(t.id, t.plan_code || "business", t.currency || "EGP")}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/30 text-xs inline-flex items-center gap-1"
                        >
                          <CheckCircle2 size={13} />
                          {isAr ? "تفعيل 30 يوم" : "Activate 30d"}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleTenantStatus(t.id, t.status)}
                          className="px-2.5 py-1 rounded-lg bg-red-600/20 text-red-300 hover:bg-red-600/30 text-xs inline-flex items-center gap-1"
                        >
                          <Ban size={13} />
                          {t.status === "suspended" ? (isAr ? "إعادة تفعيل" : "Unsuspend") : (isAr ? "إيقاف" : "Suspend")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
