import { useEffect, useState } from "react";
import {
  CreditCard,
  KeyRound,
  CheckCircle2,
  Copy,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Laptop,
  ExternalLink
} from "lucide-react";

import api from "../api";
import PageHeader from "./ui/PageHeader";

function formatMoney(cents, currency = "EGP") {
  const amount = (Number(cents || 0) / 100).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
  return `${amount} ${currency}`;
}

export default function BillingPage({ language = "ar" }) {
  const isAr = language === "ar";
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [billingCycle, setBillingCycle] = useState("monthly");
  const [selectedProvider, setSelectedProvider] = useState("paymob");
  const [busyPlan, setBusyPlan] = useState("");
  const [checkoutUrl, setCheckoutUrl] = useState("");

  const [machineId, setMachineId] = useState("");
  const [machineLabel, setMachineLabel] = useState("");
  const [issuedToken, setIssuedToken] = useState("");
  const [leaseBusy, setLeaseBusy] = useState(false);

  const [localLicenseToken, setLocalLicenseToken] = useState("");
  const [localPublicKey, setLocalPublicKey] = useState("");
  const [localActivating, setLocalActivating] = useState(false);

  async function loadOverview() {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/saas/billing/overview", { _skipAuthLogout: true });
      setOverview(res?.data?.data || null);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          (isAr
            ? "تعذر تحميل بيانات الاشتراك والترخيص."
            : "Unable to load subscription and license overview.")
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleActivateLocalLicense(e) {
    e.preventDefault();
    if (!localLicenseToken.trim()) return;
    setLocalActivating(true);
    setNotice("");
    try {
      const res = await api.post(
        "/saas/license/activate-local",
        {
          token: localLicenseToken.trim(),
          publicKey: localPublicKey.trim() || undefined
        },
        { _skipAuthLogout: true }
      );
      setLocalLicenseToken("");
      setNotice(
        res?.data?.message ||
          (isAr ? "تم تفعيل ترخيص سطح المكتب الشهري بنجاح." : "Desktop monthly license activated successfully.")
      );
      await loadOverview();
    } catch (err) {
      setNotice(
        err?.response?.data?.message ||
          (isAr ? "مفتاح الترخيص غير صالح أو منتهي الصلاحية." : "Invalid or expired desktop license token.")
      );
    } finally {
      setLocalActivating(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  async function handleCheckout(planCode) {
    setBusyPlan(planCode);
    setNotice("");
    setCheckoutUrl("");
    try {
      const currency = selectedProvider === "paymob" ? "EGP" : (selectedProvider === "manual" ? (overview?.tenant?.currency || "EGP") : "USD");
      const res = await api.post("/saas/billing/checkout", {
        planCode,
        provider: selectedProvider,
        billingCycle,
        currency
      });
      const checkout = res?.data?.data?.checkout;
      const invoice = res?.data?.data?.invoice;
      await loadOverview();
      if (checkout?.checkoutUrl) {
        setCheckoutUrl(checkout.checkoutUrl);
        setNotice(
          isAr
            ? `تم إنشاء الفاتورة ${invoice?.invoice_number} — اضغط على رابط الدفع لإتمام الاشتراك.`
            : `Invoice ${invoice?.invoice_number} created — open the checkout link to complete payment.`
        );
      } else {
        setNotice(isAr ? checkout?.instructionsAr : checkout?.instructionsEn);
      }
    } catch (err) {
      setNotice(err?.response?.data?.message || (isAr ? "فشل بدء عملية الدفع" : "Checkout failed"));
    } finally {
      setBusyPlan("");
    }
  }

  async function handleIssueLease(e) {
    e.preventDefault();
    if (!machineId.trim()) return;
    setLeaseBusy(true);
    setNotice("");
    setIssuedToken("");
    try {
      const res = await api.post("/saas/license/issue", {
        machineId: machineId.trim(),
        machineLabel: machineLabel.trim()
      });
      setIssuedToken(res?.data?.data?.token || "");
      setMachineId("");
      setMachineLabel("");
      await loadOverview();
    } catch (err) {
      setNotice(err?.response?.data?.message || (isAr ? "تعذر إصدار ترخيص سطح المكتب" : "Could not issue desktop license"));
    } finally {
      setLeaseBusy(false);
    }
  }

  async function handleRevokeLease(leaseId) {
    try {
      await api.post(`/saas/license/${encodeURIComponent(leaseId)}/revoke`, {});
      await loadOverview();
    } catch {}
  }

  const isDesktopMode = overview?.mode === "desktop";
  const desktopLicense = overview?.desktopLicense;
  const sub = overview?.subscription;
  const plan = overview?.plan;
  const usage = overview?.usage || { branches: 0, users: 0, products: 0 };

  return (
    <div className="app-page space-y-6">
      <PageHeader
        title={isAr ? "الاشتراك الشهري والفوترة" : "Subscription & Billing"}
        description={
          isAr
            ? "إدارة باقة الـ SaaS الشهرية، الدفع عبر Paymob أو Paddle/Lemon Squeezy، وتراخيص نسخة سطح المكتب"
            : "Manage monthly SaaS plans, Paymob / Paddle / Lemon Squeezy billing, and offline-capable Desktop leases"
        }
      />

      {loading ? (
        <div className="app-surface app-section text-sm text-slate-400">
          {isAr ? "جارٍ تحميل بيانات الاشتراك..." : "Loading subscription overview..."}
        </div>
      ) : error ? (
        <div className="app-surface app-section border border-amber-500/30 text-amber-200 text-sm flex items-center gap-3">
          <AlertTriangle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      ) : isDesktopMode ? (
        <>
          <section className="app-surface app-section space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs text-slate-400">
                  {isAr ? "وضع التشغيل الحالي" : "Current Runtime Mode"}
                </div>
                <h2 className="text-xl font-bold mt-0.5 flex items-center gap-2">
                  <Laptop size={20} className="text-indigo-400" />
                  {isAr ? "نسخة سطح المكتب Windows (محلية / هجينة)" : "Windows Desktop Edition (Local / Hybrid)"}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {isAr
                    ? `الشركة: ${overview?.companyName || ""} · حالة الترخيص: ${desktopLicense?.status || "standalone"}`
                    : `Company: ${overview?.companyName || ""} · License status: ${desktopLicense?.status || "standalone"}`}
                </p>
              </div>
              <button
                type="button"
                onClick={loadOverview}
                className="h-10 px-4 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 text-sm flex items-center gap-2"
              >
                <RefreshCw size={15} />
                {isAr ? "تحديث" : "Refresh"}
              </button>
            </div>

            {desktopLicense?.payload && (
              <div className="app-surface--subtle rounded-2xl p-4 text-sm space-y-1">
                <div className="font-semibold flex items-center gap-2 text-emerald-300">
                  <ShieldCheck size={16} />
                  {isAr ? "الترخيص الشهري الهجين مفعّل" : "Hybrid Monthly License Active"}
                </div>
                <div className="text-xs text-slate-400" dir="ltr">
                  Plan: {desktopLicense.payload.planCode} · Machine: {desktopLicense.payload.machineId} · Expires: {String(desktopLicense.payload.expiresAt || "").slice(0, 10)}
                </div>
              </div>
            )}

            {notice && (
              <div role="status" className="rounded-2xl border border-indigo-400/30 bg-indigo-500/10 p-4 text-sm text-indigo-200">
                {notice}
              </div>
            )}

            <form onSubmit={handleActivateLocalLicense} className="space-y-3 pt-2 border-t border-white/10">
              <div className="text-sm font-semibold flex items-center gap-2">
                <KeyRound size={16} className="text-indigo-400" />
                {isAr ? "تفعيل مفتاح ترخيص شهري (Ed25519 Offline Lease)" : "Activate Monthly Desktop License Token (Ed25519)"}
              </div>
              <p className="text-xs text-slate-400">
                {isAr
                  ? "الصق مفتاح الترخيص الموقّع الصادر من حسابك السحابي (ME1....) للتحقق منه محلياً بدون الحاجة لاتصال دائم بالإنترنت."
                  : "Paste your signed monthly lease token (ME1....) issued from your Cloud SaaS billing console to verify offline."}
              </p>
              <textarea
                dir="ltr"
                rows={3}
                value={localLicenseToken}
                onChange={(e) => setLocalLicenseToken(e.target.value)}
                placeholder="ME1.eyJ2IjoxLC..."
                className="w-full rounded-2xl bg-slate-900 border border-white/10 p-3 font-mono text-xs"
              />
              <textarea
                dir="ltr"
                rows={2}
                value={localPublicKey}
                onChange={(e) => setLocalPublicKey(e.target.value)}
                placeholder={isAr ? "المفتاح العام Ed25519 PEM (اختياري إذا كان مضبوطاً في البيئة)" : "Ed25519 Public Key PEM (optional if configured in env)"}
                className="w-full rounded-2xl bg-slate-900 border border-white/10 p-3 font-mono text-xs"
              />
              <button
                type="submit"
                disabled={localActivating || !localLicenseToken.trim()}
                className="h-10 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold disabled:opacity-50"
              >
                {localActivating ? "..." : (isAr ? "تفعيل والتحقق من الترخيص" : "Verify & Activate License")}
              </button>
            </form>
          </section>

          <section className="app-surface app-section space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="app-section-title">
                  {isAr ? "باقات الاشتراك الشهري والسنوي (Cloud SaaS + Desktop)" : "Monthly & Yearly SaaS Plans (Cloud + Desktop)"}
                </h2>
                <p className="app-section-description">
                  {isAr
                    ? "تدعم الدفع عبر Paymob لمصر (بطاقات/ميزة/فودافون كاش/فوري) وPaddle/Lemon Squeezy عالمياً مع 14 يوم تجربة مجانية."
                    : "Supports Paymob (Egypt/EGP), Paddle & Lemon Squeezy (Global/USD), and Manual Instapay with a 14-day free trial."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBillingCycle("monthly")}
                  className={`h-9 px-4 rounded-xl text-xs font-semibold ${
                    billingCycle === "monthly" ? "bg-indigo-600 text-white" : "bg-white/5 text-slate-300"
                  }`}
                >
                  {isAr ? "شهري" : "Monthly"}
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle("yearly")}
                  className={`h-9 px-4 rounded-xl text-xs font-semibold ${
                    billingCycle === "yearly" ? "bg-emerald-600 text-white" : "bg-white/5 text-slate-300"
                  }`}
                >
                  {isAr ? "سنوي (وفر 20%)" : "Yearly (Save 20%)"}
                </button>
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              {(overview?.plans || []).map((item) => {
                const egpCents = billingCycle === "yearly" ? item.price_egp_yearly_cents : item.price_egp_monthly_cents;
                const usdCents = billingCycle === "yearly" ? item.price_usd_yearly_cents : item.price_usd_monthly_cents;
                return (
                  <div key={item.code} className="app-surface--subtle rounded-2xl p-5 space-y-3">
                    <h3 className="font-bold text-base">{isAr ? item.name_ar : item.name_en}</h3>
                    <div className="text-xl font-extrabold" dir="ltr">
                      {formatMoney(egpCents, "EGP")}{" "}
                      <span className="text-xs font-normal text-slate-400">
                        / {formatMoney(usdCents, "USD")}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{isAr ? item.description_ar : item.description_en}</p>
                    <ul className="space-y-1 text-xs text-slate-300">
                      <li>• {isAr ? `حتى ${item.max_branches} فروع` : `Up to ${item.max_branches} branches`}</li>
                      <li>• {isAr ? `حتى ${item.max_users} مستخدم` : `Up to ${item.max_users} users`}</li>
                      <li>• {isAr ? `حتى ${item.max_products} صنف` : `Up to ${item.max_products} products`}</li>
                      <li>
                        • {Number(item.desktop_license_allowed) === 1
                          ? (isAr ? "يشمل ترخيص Windows Desktop الهجين" : "Includes Hybrid Windows Desktop License")
                          : (isAr ? "وصول سحابي عبر المتصفح" : "Cloud Web access")}
                      </li>
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      ) : (
        <>
          {/* Current Subscription Summary */}
          <section className="app-surface app-section space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs text-slate-400">
                  {isAr ? "الباقة الحالية" : "Current Plan"}
                </div>
                <h2 className="text-xl font-bold mt-0.5">
                  {isAr ? plan?.name_ar : plan?.name_en}
                </h2>
                <p className="text-xs text-slate-400 mt-1" dir="ltr">
                  Workspace: {overview?.tenant?.slug} · Status: {sub?.effective_status}
                </p>
              </div>
              <button
                type="button"
                onClick={loadOverview}
                className="h-10 px-4 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 text-sm flex items-center gap-2"
              >
                <RefreshCw size={15} />
                {isAr ? "تحديث" : "Refresh"}
              </button>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              {[
                { label: isAr ? "الفروع النشطة" : "Active Branches", used: usage.branches, max: plan?.max_branches || 1 },
                { label: isAr ? "المستخدمون" : "Active Users", used: usage.users, max: plan?.max_users || 1 },
                { label: isAr ? "الأصناف / المنتجات" : "Products", used: usage.products, max: plan?.max_products || 1 }
              ].map((meter) => {
                const pct = Math.min(100, Math.round((meter.used / Math.max(1, meter.max)) * 100));
                return (
                  <div key={meter.label} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                    <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                      <span>{meter.label}</span>
                      <span dir="ltr" className="font-semibold">{meter.used} / {meter.max}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${pct >= 90 ? "bg-red-500" : "bg-indigo-500"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Checkout & Upgrade */}
          <section className="app-surface app-section space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CreditCard size={18} className="text-indigo-400" />
                <h2 className="app-section-title">
                  {isAr ? "الترقية أو التجديد الشهري / السنوي" : "Upgrade or Renew Plan"}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBillingCycle("monthly")}
                  className={`h-9 px-4 rounded-xl text-xs font-semibold ${
                    billingCycle === "monthly" ? "bg-indigo-600 text-white" : "bg-white/5 text-slate-300"
                  }`}
                >
                  {isAr ? "شهري" : "Monthly"}
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle("yearly")}
                  className={`h-9 px-4 rounded-xl text-xs font-semibold ${
                    billingCycle === "yearly" ? "bg-emerald-600 text-white" : "bg-white/5 text-slate-300"
                  }`}
                >
                  {isAr ? "سنوي (وفر 20%)" : "Yearly (Save 20%)"}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                {isAr ? "اختر بوابة الدفع" : "Select Payment Gateway"}
              </label>
              <select
                value={selectedProvider}
                onChange={(e) => setSelectedProvider(e.target.value)}
                className="w-full sm:w-96 h-11 rounded-2xl bg-slate-900 border border-white/10 px-4 text-sm"
              >
                {(overview?.providers || []).map((prov) => (
                  <option key={prov.id} value={prov.id}>
                    {isAr ? prov.label_ar : prov.label_en}
                  </option>
                ))}
              </select>
            </div>

            {notice && (
              <div role="status" className="rounded-2xl border border-indigo-400/30 bg-indigo-500/10 p-4 text-sm text-indigo-200 space-y-2">
                <div>{notice}</div>
                {checkoutUrl && (
                  <a
                    href={checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-emerald-300 underline font-semibold"
                  >
                    {isAr ? "فتح صفحة الدفع الآمنة" : "Open Secure Checkout"}
                    <ExternalLink size={14} />
                  </a>
                )}
              </div>
            )}

            <div className="grid md:grid-cols-3 gap-4">
              {(overview?.plans || []).map((item) => {
                const isEgp = selectedProvider === "paymob" || (selectedProvider === "manual" && (overview?.tenant?.currency || "EGP") === "EGP");
                const cents = isEgp
                  ? (billingCycle === "yearly" ? item.price_egp_yearly_cents : item.price_egp_monthly_cents)
                  : (billingCycle === "yearly" ? item.price_usd_yearly_cents : item.price_usd_monthly_cents);
                const isCurrent = plan?.code === item.code;

                return (
                  <div
                    key={item.code}
                    className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                      isCurrent ? "border-indigo-400/50 bg-indigo-500/10" : "border-white/10 bg-white/5"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-base">{isAr ? item.name_ar : item.name_en}</h3>
                        {isCurrent && <CheckCircle2 size={18} className="text-emerald-400" />}
                      </div>
                      <div className="text-2xl font-extrabold mt-2" dir="ltr">
                        {formatMoney(cents, isEgp ? "EGP" : "USD")}
                        <span className="text-xs font-normal text-slate-400">
                          /{billingCycle === "yearly" ? (isAr ? "سنة" : "yr") : (isAr ? "شهر" : "mo")}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-2">
                        {isAr ? item.description_ar : item.description_en}
                      </p>
                      <ul className="mt-3 space-y-1 text-xs text-slate-300">
                        <li>• {isAr ? `حتى ${item.max_branches} فروع` : `Up to ${item.max_branches} branches`}</li>
                        <li>• {isAr ? `حتى ${item.max_users} مستخدم` : `Up to ${item.max_users} users`}</li>
                        <li>• {isAr ? `حتى ${item.max_products} صنف` : `Up to ${item.max_products} products`}</li>
                        <li>
                          • {Number(item.desktop_license_allowed) === 1
                            ? (isAr ? "يشمل ترخيص Desktop POS الهجين" : "Includes Hybrid Desktop POS License")
                            : (isAr ? "سحابي عبر المتصفح فقط" : "Cloud Web access")}
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={busyPlan === item.code}
                      onClick={() => handleCheckout(item.code)}
                      className="w-full h-10 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold disabled:opacity-60"
                    >
                      {busyPlan === item.code
                        ? "..."
                        : (isAr ? "اختيار والدفع" : "Subscribe / Upgrade")}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Hybrid Desktop Ed25519 License Management */}
          <section className="app-surface app-section space-y-4">
            <div className="flex items-center gap-2">
              <Laptop size={18} className="text-emerald-400" />
              <h2 className="app-section-title">
                {isAr ? "تراخيص نسخة سطح المكتب الشهرية (Ed25519 Offline Lease)" : "Hybrid Desktop Monthly Licenses"}
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              {isAr
                ? "أصدر مفتاح ترخيص موقّع رقمياً لجهاز Windows POS يعمل حتى عند انقطاع الإنترنت ويتجدد مع اشتراكك الشهري."
                : "Issue cryptographically signed Ed25519 leases for Windows Desktop POS workstations (works offline with grace period)."}
            </p>

            <form onSubmit={handleIssueLease} className="grid sm:grid-cols-3 gap-3">
              <input
                dir="ltr"
                value={machineId}
                onChange={(e) => setMachineId(e.target.value)}
                placeholder={isAr ? "معرّف الجهاز (مثال: POS-CAIRO-01)" : "Machine ID (e.g., POS-MAIN-01)"}
                className="h-10 rounded-xl bg-slate-900 border border-white/10 px-3 text-sm"
              />
              <input
                value={machineLabel}
                onChange={(e) => setMachineLabel(e.target.value)}
                placeholder={isAr ? "وصف الجهاز (كاشير الفرع الرئيسي)" : "Label (Main POS Desk)"}
                className="h-10 rounded-xl bg-slate-900 border border-white/10 px-3 text-sm"
              />
              <button
                type="submit"
                disabled={leaseBusy || !machineId.trim()}
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <KeyRound size={15} />
                {isAr ? "إصدار ترخيص شهري" : "Issue Monthly Lease"}
              </button>
            </form>

            {issuedToken && (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-emerald-300 font-semibold">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck size={15} />
                    {isAr ? "مفتاح الترخيص الموقّع (انسخه في تطبيق Windows)" : "Signed License Lease Token"}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(issuedToken)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30"
                  >
                    <Copy size={13} />
                    {isAr ? "نسخ" : "Copy"}
                  </button>
                </div>
                <code className="block break-all text-[11px] bg-slate-950/70 p-3 rounded-xl text-emerald-200" dir="ltr">
                  {issuedToken}
                </code>
              </div>
            )}

            {(overview?.desktopLeases || []).length > 0 && (
              <div className="space-y-2">
                {overview.desktopLeases.map((lease) => (
                  <div key={lease.lease_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs">
                    <div>
                      <strong dir="ltr">{lease.machine_id}</strong>{" "}
                      {lease.machine_label && <span className="text-slate-400">({lease.machine_label})</span>}
                      <span className="text-slate-400 ms-2" dir="ltr">
                        Expires: {String(lease.expires_at || "").slice(0, 10)}
                      </span>
                    </div>
                    {lease.revoked_at ? (
                      <span className="text-red-400">{isAr ? "ملغى" : "Revoked"}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRevokeLease(lease.lease_id)}
                        className="px-3 py-1 rounded-lg bg-red-500/15 text-red-300 hover:bg-red-500/25"
                      >
                        {isAr ? "إلغاء الترخيص" : "Revoke"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Invoices */}
          <section className="app-surface app-section space-y-3">
            <h2 className="app-section-title">
              {isAr ? "سجل فواتير الاشتراك" : "Subscription Invoices"}
            </h2>
            {(overview?.invoices || []).length === 0 ? (
              <p className="text-sm text-slate-400">
                {isAr ? "لا توجد فواتير مسجلة بعد." : "No billing invoices yet."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400 text-xs">
                      <th className="py-2 text-start">{isAr ? "رقم الفاتورة" : "Invoice #"}</th>
                      <th className="py-2 text-start">{isAr ? "الباقة" : "Plan"}</th>
                      <th className="py-2 text-start">{isAr ? "البوابة" : "Provider"}</th>
                      <th className="py-2 text-start">{isAr ? "المبلغ" : "Amount"}</th>
                      <th className="py-2 text-start">{isAr ? "الحالة" : "Status"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.invoices.map((inv) => (
                      <tr key={inv.id} className="border-b border-white/5">
                        <td className="py-2 font-mono text-xs" dir="ltr">{inv.invoice_number}</td>
                        <td className="py-2">{inv.plan_code} ({inv.billing_cycle})</td>
                        <td className="py-2 uppercase text-xs">{inv.provider}</td>
                        <td className="py-2" dir="ltr">{formatMoney(inv.amount_cents, inv.currency)}</td>
                        <td className="py-2">
                          <span className={`px-2 py-0.5 rounded-full text-xs ${
                            inv.status === "paid"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : inv.status === "failed"
                                ? "bg-red-500/20 text-red-300"
                                : "bg-amber-500/20 text-amber-300"
                          }`}>
                            {inv.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
