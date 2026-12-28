import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Building2,
  CheckCircle2,
  Globe,
  KeyRound,
  Loader2,
  Mail,
  Sparkles,
  UserPlus,
  AlertCircle
} from "lucide-react";

import api from "../api";
import { APP_VERSION } from "../utils/appVersion";

function slugify(value) {
  const cleaned = String(value || "")
    .trim()
    .slice(0, 120)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-");
  let start = 0;
  let end = cleaned.length;
  while (start < end && cleaned[start] === "-") start += 1;
  while (end > start && cleaned[end - 1] === "-") end -= 1;
  return cleaned.slice(start, end).slice(0, 40);
}

export default function SignupPage({
  setUser,
  language = "ar",
  setLanguage
}) {
  const navigate = useNavigate();
  const isAr = language === "ar";

  const [plans, setPlans] = useState([]);
  const [companyName, setCompanyName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerUsername, setOwnerUsername] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [currency, setCurrency] = useState("EGP");
  const [planCode, setPlanCode] = useState("business");
  const [coaMode, setCoaMode] = useState("empty");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/saas/plans", { _skipAuthLogout: true })
      .then((res) => {
        if (Array.isArray(res?.data?.data)) setPlans(res.data.data);
      })
      .catch(() => {});
  }, []);

  function handleCompanyChange(val) {
    setCompanyName(val);
    if (!slugEdited) {
      setSlug(slugify(val));
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.post("/saas/signup", {
        companyName: companyName.trim(),
        slug: slugify(slug || companyName),
        ownerEmail: ownerEmail.trim(),
        ownerUsername: ownerUsername.trim(),
        ownerPassword,
        phone: phone.trim(),
        currency,
        language,
        planCode,
        coaMode
      });

      const { user, token, tenant } = res.data || {};
      if (!user || !token) throw new Error("Invalid signup response");

      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      if (tenant?.slug) localStorage.setItem("tenant_slug", tenant.slug);
      localStorage.setItem(
        "app_settings",
        JSON.stringify({
          company_name: tenant?.company_name || companyName.trim(),
          currency,
          phone: phone.trim()
        })
      );

      setUser?.(user);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          (isAr ? "تعذر إنشاء مساحة العمل" : "Failed to create workspace")
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-3xl rounded-3xl border border-white/10 bg-slate-900/90 backdrop-blur-xl shadow-2xl p-6 md:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <Sparkles size={22} />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold">
                {isAr ? "ابدأ تجربتك المجانية لمدة 14 يوماً" : "Start Your 14-Day Free Trial"}
              </h1>
              <p className="text-xs md:text-sm text-slate-400">
                {isAr
                  ? "مساحة عمل سحابية بقاعدة بيانات معزولة وفارغة 100% لشركتك — بدون بطاقة بنكية الآن"
                  : "Isolated clean-slate cloud workspace for your business — no credit card required"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLanguage?.(isAr ? "en" : "ar")}
            className="h-9 px-3 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-semibold flex items-center gap-1.5"
          >
            <Globe size={14} />
            {isAr ? "English" : "العربية"}
          </button>
        </div>

        {error && (
          <div role="alert" className="mt-5 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-300 text-sm flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {/* Plan selector */}
          {plans.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {isAr ? "اختر باقة التجربة (يمكنك التغيير لاحقاً)" : "Choose Trial Plan (Change Anytime)"}
              </label>
              <div className="grid sm:grid-cols-3 gap-3">
                {plans.map((p) => {
                  const selected = planCode === p.code;
                  const priceLabel = currency === "EGP"
                    ? `${Math.round(p.price_egp_monthly_cents / 100)} EGP / ${isAr ? "شهر" : "mo"}`
                    : `$${Math.round(p.price_usd_monthly_cents / 100)} / ${isAr ? "شهر" : "mo"}`;
                  return (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => setPlanCode(p.code)}
                      className={`text-start rounded-2xl p-3.5 border transition ${
                        selected
                          ? "bg-indigo-600/20 border-indigo-400/60"
                          : "bg-slate-950/50 border-white/10 hover:border-white/25"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm">{isAr ? p.name_ar : p.name_en}</span>
                        {selected && <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />}
                      </div>
                      <div className="text-xs font-bold text-indigo-300 mt-1" dir="ltr">{priceLabel}</div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {isAr ? p.description_ar : p.description_en}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="signup-company" className="block text-sm text-slate-300 mb-1.5">
                {isAr ? "اسم الشركة / المتجر *" : "Company / Store Name *"}
              </label>
              <div className="relative">
                <Building2 size={16} className="absolute start-3.5 top-3.5 text-slate-400" />
                <input
                  id="signup-company"
                  required
                  value={companyName}
                  onChange={(e) => handleCompanyChange(e.target.value)}
                  placeholder={isAr ? "شركة النور للتجارة" : "Al-Noor Trading"}
                  className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 ps-10 pe-4 text-sm outline-none focus:border-indigo-400"
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-slug" className="block text-sm text-slate-300 mb-1.5">
                {isAr ? "معرّف مساحة العمل (Slug إنجليزي) *" : "Workspace Slug *"}
              </label>
              <input
                id="signup-slug"
                dir="ltr"
                required
                value={slug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(slugify(e.target.value));
                }}
                placeholder="al-noor-store"
                className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 px-4 text-sm outline-none focus:border-indigo-400"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="signup-email" className="block text-sm text-slate-300 mb-1.5">
                {isAr ? "البريد الإلكتروني للمالك *" : "Owner Email *"}
              </label>
              <div className="relative">
                <Mail size={16} className="absolute start-3.5 top-3.5 text-slate-400" />
                <input
                  id="signup-email"
                  type="email"
                  dir="ltr"
                  required
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="owner@company.com"
                  className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 ps-10 pe-4 text-sm outline-none focus:border-indigo-400"
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-phone" className="block text-sm text-slate-300 mb-1.5">
                {isAr ? "رقم الهاتف / واتساب" : "Phone / WhatsApp"}
              </label>
              <input
                id="signup-phone"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+2010XXXXXXXX"
                className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 px-4 text-sm outline-none focus:border-indigo-400"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="signup-username" className="block text-sm text-slate-300 mb-1.5">
                {isAr ? "اسم مستخدم المالك *" : "Owner Username *"}
              </label>
              <div className="relative">
                <UserPlus size={16} className="absolute start-3.5 top-3.5 text-slate-400" />
                <input
                  id="signup-username"
                  dir="ltr"
                  required
                  value={ownerUsername}
                  onChange={(e) => setOwnerUsername(e.target.value)}
                  placeholder="owner_admin"
                  className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 ps-10 pe-4 text-sm outline-none focus:border-indigo-400"
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-sm text-slate-300 mb-1.5">
                {isAr ? "كلمة المرور *" : "Password *"}
              </label>
              <div className="relative">
                <KeyRound size={16} className="absolute start-3.5 top-3.5 text-slate-400" />
                <input
                  id="signup-password"
                  type="password"
                  required
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder={isAr ? "8 أحرف وأرقام على الأقل" : "Min 8 chars, letters + numbers"}
                  className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 ps-10 pe-4 text-sm outline-none focus:border-indigo-400"
                />
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="signup-currency" className="block text-sm text-slate-300 mb-1.5">
                {isAr ? "العملة الأساسية" : "Currency"}
              </label>
              <select
                id="signup-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 px-4 text-sm outline-none focus:border-indigo-400"
              >
                <option value="EGP">EGP — جنيه مصري</option>
                <option value="SAR">SAR — ريال سعودي</option>
                <option value="AED">AED — درهم إماراتي</option>
                <option value="USD">USD — US Dollar</option>
                <option value="EUR">EUR — Euro</option>
              </select>
            </div>

            <div>
              <label htmlFor="signup-coa" className="block text-sm text-slate-300 mb-1.5">
                {isAr ? "دليل الحسابات" : "Chart of Accounts"}
              </label>
              <select
                id="signup-coa"
                value={coaMode}
                onChange={(e) => setCoaMode(e.target.value)}
                className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 px-4 text-sm outline-none focus:border-indigo-400"
              >
                <option value="empty">{isAr ? "فارغ 100% (أضف حساباتك بنفسك)" : "100% Empty (Build your own)"}</option>
                <option value="standard">{isAr ? "دليل حسابات قياسي جاهز للتعديل" : "Standard Bilingual COA"}</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
            <Link to="/login" className="text-sm text-indigo-300 hover:text-indigo-200">
              {isAr ? "لديك حساب بالفعل؟ تسجيل الدخول" : "Already have a workspace? Sign in"}
            </Link>

            <button
              type="submit"
              disabled={loading}
              className="h-11 px-7 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-60"
            >
              {loading && <Loader2 size={16} className="animate-spin" />}
              {isAr ? "إنشاء مساحة العمل الآن" : "Create Free Trial Workspace"}
            </button>
          </div>
        </form>

        <div className="mt-5 text-center text-xs text-slate-500" dir="ltr">
          Magic Eye ERP Cloud SaaS v{APP_VERSION}
        </div>
      </div>
    </div>
  );
}
