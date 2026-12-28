import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  CheckCircle2,
  Database,
  Globe,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  UserPlus,
  AlertCircle
} from "lucide-react";

import api from "../api";
import { APP_VERSION } from "../utils/appVersion";

const CURRENCIES = [
  { code: "EGP", labelAr: "جنيه مصري (EGP)", labelEn: "Egyptian Pound (EGP)" },
  { code: "SAR", labelAr: "ريال سعودي (SAR)", labelEn: "Saudi Riyal (SAR)" },
  { code: "AED", labelAr: "درهم إماراتي (AED)", labelEn: "UAE Dirham (AED)" },
  { code: "USD", labelAr: "دولار أمريكي (USD)", labelEn: "US Dollar (USD)" },
  { code: "EUR", labelAr: "يورو (EUR)", labelEn: "Euro (EUR)" },
  { code: "KWD", labelAr: "دينار كويتي (KWD)", labelEn: "Kuwaiti Dinar (KWD)" },
  { code: "QAR", labelAr: "ريال قطري (QAR)", labelEn: "Qatari Riyal (QAR)" },
  { code: "JOD", labelAr: "دينار أردني (JOD)", labelEn: "Jordanian Dinar (JOD)" }
];

export default function SetupWizardPage({
  setUser,
  setNeedsSetup,
  language = "ar",
  setLanguage,
  theme = "dark",
  setTheme
}) {
  const navigate = useNavigate();
  const isAr = language === "ar";

  const [step, setStep] = useState(1);
  const [companyName, setCompanyName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [currency, setCurrency] = useState("EGP");
  const [printerWidth, setPrinterWidth] = useState("80mm");
  const [branchName, setBranchName] = useState(isAr ? "الفرع الرئيسي" : "Main Branch");
  const [branchCode, setBranchCode] = useState("MAIN");

  const [ownerUsername, setOwnerUsername] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [coaMode, setCoaMode] = useState("empty");
  const [loadDemoData, setLoadDemoData] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function toggleLanguage(nextLang) {
    setLanguage?.(nextLang);
    if (branchName === "الفرع الرئيسي" && nextLang === "en") setBranchName("Main Branch");
    if (branchName === "Main Branch" && nextLang === "ar") setBranchName("الفرع الرئيسي");
  }

  function validateStep(currentStep) {
    setError("");
    if (currentStep === 1) {
      if (companyName.trim().length < 2) {
        setError(isAr ? "يرجى إدخال اسم الشركة أو المتجر (حرفان على الأقل)." : "Please enter your company or store name (at least 2 characters).");
        return false;
      }
      if (branchName.trim().length < 2) {
        setError(isAr ? "يرجى إدخال اسم الفرع الرئيسي." : "Please enter your main branch name.");
        return false;
      }
    }
    if (currentStep === 2) {
      if (!/^[a-zA-Z0-9_]{3,30}$/.test(ownerUsername.trim())) {
        setError(
          isAr
            ? "اسم المستخدم يجب أن يكون من 3 إلى 30 حرفاً إنجليزياً أو أرقاماً أو شرطة سفلية (_)."
            : "Username must be 3-30 letters, numbers, or underscores."
        );
        return false;
      }
      if (ownerPassword.length < 8 || !/[A-Za-z]/.test(ownerPassword) || !/\d/.test(ownerPassword)) {
        setError(
          isAr
            ? "كلمة المرور يجب أن لا تقل عن 8 أحرف وتحتوي على حروف وأرقام."
            : "Password must be at least 8 characters and contain both letters and numbers."
        );
        return false;
      }
      if (ownerPassword !== confirmPassword) {
        setError(isAr ? "كلمتا المرور غير متطابقتين." : "Passwords do not match.");
        return false;
      }
    }
    return true;
  }

  function nextStep() {
    if (validateStep(step)) {
      setStep((s) => Math.min(3, s + 1));
    }
  }

  async function handleFinish(e) {
    e.preventDefault();
    if (!validateStep(1) || !validateStep(2)) return;

    setSubmitting(true);
    setError("");
    try {
      const res = await api.post("/setup/initialize", {
        companyName: companyName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        language,
        theme,
        currency,
        printerWidth,
        branchName: branchName.trim(),
        branchCode: branchCode.trim() || "MAIN",
        ownerUsername: ownerUsername.trim(),
        ownerPassword,
        coaMode,
        loadDemoData
      });

      const { user, token, settings } = res.data || {};
      if (!user || !token) {
        throw new Error(isAr ? "استجابة غير صالحة من الخادم" : "Invalid server response");
      }

      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      if (settings) {
        localStorage.setItem("app_settings", JSON.stringify(settings));
      }

      setNeedsSetup?.(false);
      setUser?.(user);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          (isAr ? "تعذر تهيئة النظام" : "Failed to initialize workspace")
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-2xl rounded-3xl border border-white/10 bg-slate-900/90 backdrop-blur-xl shadow-2xl p-6 md:p-10">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <Sparkles size={22} />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold">
                {isAr ? "إعداد مساحة العمل الجديدة" : "Set Up Your Fresh Workspace"}
              </h1>
              <p className="text-xs md:text-sm text-slate-400">
                {isAr
                  ? "قاعدة بيانات فارغة 100% جاهزة لبيانات شركتك فقط"
                  : "100% clean-slate database ready for your business data"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleLanguage(isAr ? "en" : "ar")}
              className="h-9 px-3 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-semibold flex items-center gap-1.5"
            >
              <Globe size={14} />
              {isAr ? "English" : "العربية"}
            </button>
            <button
              type="button"
              onClick={() => setTheme?.(theme === "dark" ? "light" : "dark")}
              className="h-9 px-3 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-semibold"
            >
              {theme === "dark" ? (isAr ? "فاتح" : "Light") : (isAr ? "داكن" : "Dark")}
            </button>
          </div>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-3 gap-2 my-6" role="list" aria-label="Setup steps">
          {[
            { num: 1, label: isAr ? "1. هوية الشركة" : "1. Company" },
            { num: 2, label: isAr ? "2. حساب المالك" : "2. Owner Account" },
            { num: 3, label: isAr ? "3. خيارات البداية" : "3. Starting Data" }
          ].map((item) => (
            <div
              key={item.num}
              role="listitem"
              className={`rounded-2xl px-3 py-2.5 text-center text-xs md:text-sm font-semibold border transition ${
                step === item.num
                  ? "bg-indigo-600/20 border-indigo-400/50 text-indigo-200"
                  : step > item.num
                    ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                    : "bg-white/5 border-white/10 text-slate-400"
              }`}
            >
              {item.label}
            </div>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-300 text-sm flex items-center gap-2"
          >
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleFinish} className="space-y-5">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label htmlFor="setup-company" className="block text-sm text-slate-300 mb-1.5">
                  {isAr ? "اسم الشركة / المتجر *" : "Company / Store Name *"}
                </label>
                <div className="relative">
                  <Building2 size={16} className="absolute start-3.5 top-3.5 text-slate-400" />
                  <input
                    id="setup-company"
                    autoFocus
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder={isAr ? "مثال: شركة النور للتجارة" : "e.g., Al-Noor Trading Co."}
                    className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 ps-10 pe-4 text-sm focus:border-indigo-400 outline-none"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="setup-branch" className="block text-sm text-slate-300 mb-1.5">
                    {isAr ? "اسم الفرع الرئيسي *" : "Main Branch Name *"}
                  </label>
                  <input
                    id="setup-branch"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 px-4 text-sm focus:border-indigo-400 outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="setup-branch-code" className="block text-sm text-slate-300 mb-1.5">
                    {isAr ? "كود الفرع" : "Branch Code"}
                  </label>
                  <input
                    id="setup-branch-code"
                    dir="ltr"
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
                    placeholder="MAIN"
                    className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 px-4 text-sm focus:border-indigo-400 outline-none"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="setup-currency" className="block text-sm text-slate-300 mb-1.5">
                    {isAr ? "العملة الأساسية" : "Base Currency"}
                  </label>
                  <select
                    id="setup-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 px-4 text-sm focus:border-indigo-400 outline-none"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {isAr ? c.labelAr : c.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="setup-printer" className="block text-sm text-slate-300 mb-1.5">
                    {isAr ? "مقاس الطباعة الافتراضي" : "Default Receipt Width"}
                  </label>
                  <select
                    id="setup-printer"
                    value={printerWidth}
                    onChange={(e) => setPrinterWidth(e.target.value)}
                    className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 px-4 text-sm focus:border-indigo-400 outline-none"
                  >
                    <option value="80mm">80mm (Thermal)</option>
                    <option value="58mm">58mm (Thermal)</option>
                    <option value="A4">A4</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="setup-phone" className="block text-sm text-slate-300 mb-1.5">
                    {isAr ? "الهاتف (اختياري)" : "Phone (Optional)"}
                  </label>
                  <input
                    id="setup-phone"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 px-4 text-sm focus:border-indigo-400 outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="setup-address" className="block text-sm text-slate-300 mb-1.5">
                    {isAr ? "العنوان (اختياري)" : "Address (Optional)"}
                  </label>
                  <input
                    id="setup-address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 px-4 text-sm focus:border-indigo-400 outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-indigo-400/20 bg-indigo-500/10 p-4 text-xs md:text-sm text-indigo-200 flex items-start gap-2.5">
                <ShieldCheck size={18} className="shrink-0 mt-0.5" />
                <span>
                  {isAr
                    ? "أنت تختار بيانات دخول المالك (Owner) بنفسك — لن يتم إنشاء حسابات افتراضية أو كلمات مرور عشوائية."
                    : "Choose your own Owner credentials — no hardcoded accounts or random popup passwords are created."}
                </span>
              </div>

              <div>
                <label htmlFor="setup-username" className="block text-sm text-slate-300 mb-1.5">
                  {isAr ? "اسم مستخدم المالك *" : "Owner Username *"}
                </label>
                <div className="relative">
                  <UserPlus size={16} className="absolute start-3.5 top-3.5 text-slate-400" />
                  <input
                    id="setup-username"
                    dir="ltr"
                    autoFocus
                    value={ownerUsername}
                    onChange={(e) => setOwnerUsername(e.target.value)}
                    placeholder="owner_admin"
                    className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 ps-10 pe-4 text-sm focus:border-indigo-400 outline-none"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="setup-password" className="block text-sm text-slate-300 mb-1.5">
                    {isAr ? "كلمة المرور *" : "Password *"}
                  </label>
                  <div className="relative">
                    <KeyRound size={16} className="absolute start-3.5 top-3.5 text-slate-400" />
                    <input
                      id="setup-password"
                      type="password"
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      placeholder={isAr ? "8 أحرف وأرقام على الأقل" : "Min 8 chars, letters + numbers"}
                      className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 ps-10 pe-4 text-sm focus:border-indigo-400 outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="setup-password-confirm" className="block text-sm text-slate-300 mb-1.5">
                    {isAr ? "تأكيد كلمة المرور *" : "Confirm Password *"}
                  </label>
                  <input
                    id="setup-password-confirm"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full h-11 rounded-2xl bg-slate-950/70 border border-white/10 px-4 text-sm focus:border-indigo-400 outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCoaMode("empty")}
                  className={`text-start rounded-2xl p-4 border transition ${
                    coaMode === "empty"
                      ? "bg-indigo-600/20 border-indigo-400/60"
                      : "bg-slate-950/50 border-white/10 hover:border-white/25"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <Database size={18} className="text-indigo-300" />
                    {coaMode === "empty" && <CheckCircle2 size={18} className="text-emerald-400" />}
                  </div>
                  <div className="font-semibold text-sm">
                    {isAr ? "قاعدة بيانات فارغة 100%" : "100% Empty Database"}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {isAr
                      ? "صفر منتجات، صفر عملاء، وصفر حسابات مسبقة — تضيف كل شيء بحرية كاملة."
                      : "Zero products, zero customers, and zero pre-seeded accounts — full freedom."}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setCoaMode("standard")}
                  className={`text-start rounded-2xl p-4 border transition ${
                    coaMode === "standard"
                      ? "bg-indigo-600/20 border-indigo-400/60"
                      : "bg-slate-950/50 border-white/10 hover:border-white/25"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <Sparkles size={18} className="text-emerald-300" />
                    {coaMode === "standard" && <CheckCircle2 size={18} className="text-emerald-400" />}
                  </div>
                  <div className="font-semibold text-sm">
                    {isAr ? "دليل حسابات قياسي جاهز" : "Standard Chart of Accounts"}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {isAr
                      ? `يُحمّل 23 حساباً قياسياً بعملة (${currency}) مع إبقاء المخزون والمبيعات فارغة تماماً.`
                      : `Loads 23 standard bilingual accounts in (${currency}); products & sales stay 100% empty.`}
                  </p>
                </button>
              </div>

              <label className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-950/50 p-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={loadDemoData}
                  onChange={(e) => setLoadDemoData(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-indigo-500"
                />
                <div className="text-xs md:text-sm">
                  <div className="font-medium text-slate-200">
                    {isAr
                      ? "تحميل 3 منتجات تجريبية للاستكشاف (اختياري — مغلق افتراضياً)"
                      : "Load 3 sample products for evaluation (optional — off by default)"}
                  </div>
                  <p className="text-slate-400 text-xs mt-0.5">
                    {isAr
                      ? "اترك هذا الخيار مغلقاً إذا كنت تريد البدء ببيانات متجرك الحقيقية فوراً."
                      : "Leave unchecked to start with a completely clean workspace for live operations."}
                  </p>
                </div>
              </label>
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-between gap-3 pt-4 border-t border-white/10">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setStep((s) => s - 1);
                }}
                className="h-11 px-5 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 text-sm font-medium"
              >
                {isAr ? "السابق" : "Back"}
              </button>
            ) : (
              <span className="text-xs text-slate-500" dir="ltr">
                Magic Eye ERP v{APP_VERSION}
              </span>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={nextStep}
                className="h-11 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
              >
                {isAr ? "التالي" : "Next"}
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="h-11 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-60"
              >
                {submitting && <Loader2 size={16} className="animate-spin" />}
                {isAr ? "إنشاء مساحة العمل والبدء" : "Initialize & Launch"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
