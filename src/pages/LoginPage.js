import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import {
  Link,
  useNavigate
} from "react-router-dom";

import {
  Eye,
  EyeOff,
  Lock,
  User,
  Loader2,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  AlertCircle
} from "lucide-react";

import api from "../api";
import { APP_VERSION } from "../utils/appVersion";
import { logoOrDefault } from "../utils/branding";
import { getHomePage } from "../utils/permissions";

/* =====================================
   CLOCK
===================================== */

const LiveClock =
  memo(function LiveClock({ isArabic = true }) {
    const [time, setTime] =
      useState(
        new Date()
      );

    useEffect(() => {
      const t =
        setInterval(
          () =>
            setTime(
              new Date()
            ),
          1000
        );

      return () =>
        clearInterval(
          t
        );
    }, []);

    const greeting =
      useMemo(() => {
        const h = time.getHours();
        if (isArabic) {
          if (h < 12) return "صباح الخير";
          if (h < 18) return "مساء الخير";
          return "مساء الخير";
        }
        if (h < 12) return "Good Morning";
        if (h < 18) return "Good Afternoon";
        return "Good Evening";
      }, [time, isArabic]);

    const timeText = useMemo(() => {
      if (isArabic) {
        const h24 = time.getHours();
        const period = h24 < 12 ? "ص" : "م";
        const h12 = String(h24 % 12 || 12).padStart(2, "0");
        const m = String(time.getMinutes()).padStart(2, "0");
        const s = String(time.getSeconds()).padStart(2, "0");
        return { main: `${h12}:${m}:${s}`, period };
      }
      return { main: time.toLocaleTimeString("en-US"), period: "" };
    }, [time, isArabic]);

    return (
      <div className="mt-10 rounded-3xl border border-white/10 bg-white/5 p-5">
        <p className="text-sm text-slate-400">
          {greeting}
        </p>

        <h2 className="text-3xl font-bold mt-2 flex items-baseline gap-2">
          <span dir="ltr">{timeText.main}</span>
          {timeText.period && <span className="text-lg font-semibold text-indigo-300">{timeText.period}</span>}
        </h2>

        <p className="text-sm text-slate-400 mt-2" dir="ltr">
          {time.toLocaleDateString(isArabic ? "en-GB" : "en-US")}
        </p>
      </div>
    );
  });

/* =====================================
   FEATURE
===================================== */

const Feature =
  memo(function Feature({
    icon,
    title,
    text
  }) {
    return (
      <div className="rounded-3xl border border-white/10 bg-white/5 p-5">

        <div className="flex items-start gap-3">

          <div className="w-10 h-10 rounded-2xl bg-indigo-600/20 flex items-center justify-center">
            {icon}
          </div>

          <div>
            <h3 className="font-semibold">
              {title}
            </h3>

            <p className="text-sm text-slate-400 mt-1">
              {text}
            </p>
          </div>

        </div>

      </div>
    );
  });

/* =====================================
   COMPONENT
===================================== */

export default function LoginPage({
  setUser,
  saasMode = false
}) {
  const navigate =
    useNavigate();

  const passRef =
    useRef(null);

  const mountedRef =
    useRef(true);

  const [company, setCompany] =
    useState(
      "Magic Eye Store"
    );

  const [logo, setLogo] =
    useState(
      "/logo.png"
    );

  const [username, setUsername] =
    useState("");

  const [tenantSlug, setTenantSlug] = useState(
    () => localStorage.getItem("tenant_slug") || ""
  );

  const [password, setPassword] =
    useState("");

  const [remember, setRemember] =
    useState(true);

  const [showPass, setShowPass] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  const [capsLock, setCapsLock] =
    useState(false);

  /* =====================================
     INIT
  ===================================== */

  useEffect(() => {
    mountedRef.current =
      true;

    try {
      const saved =
        localStorage.getItem(
          "app_settings"
        );

      if (saved) {
        const s =
          JSON.parse(saved);

        setCompany(
          s.company_name ||
            s.companyName ||
            "Magic Eye Store"
        );

        setLogo(
          logoOrDefault(s.logo)
        );
      }

      const remembered =
        localStorage.getItem(
          "remember_username"
        );

      if (remembered) {
        setUsername(
          remembered
        );
      }

    } catch (
      err
    ) {
      console.error(
        "Settings error:",
        err
      );
    }

    return () => {
      mountedRef.current =
        false;
    };
  }, []);

  /* =====================================
     DERIVED
  ===================================== */

  const disabled =
    loading ||
    !username.trim() ||
    !password;

  /* =====================================
     SUBMIT
  ===================================== */

  async function submit(
    e
  ) {
    e.preventDefault();

    if (
      disabled
    ) {
      return;
    }

    setError("");

    try {
      setLoading(
        true
      );

      const res =
        await api.post(
          "/auth/login",
          {
            username:
              username.trim(),

            password,
            ...(saasMode && tenantSlug.trim()
              ? { tenantSlug: tenantSlug.trim().toLowerCase() }
              : {})
          }
        );

      const user =
        res.data
          ?.user;
      const token =
        res.data
          ?.token;

      if (!user || !token) {
        throw new Error(
          "Invalid server response"
        );
      }

      localStorage.setItem("token", token);
      if (saasMode && tenantSlug.trim()) {
        localStorage.setItem("tenant_slug", tenantSlug.trim().toLowerCase());
      }

      localStorage.setItem(
        "user",
        JSON.stringify(
          user
        )
      );

      if (
        remember
      ) {
        localStorage.setItem(
          "remember_username",
          username.trim()
        );
      } else {
        localStorage.removeItem(
          "remember_username"
        );
      }

      if (
        mountedRef.current
      ) {
        setUser(user);

  navigate(getHomePage(user.role));
      }

    } catch (
      err
    ) {
      console.error(
        "Login failed:",
        err
      );

      if (
        mountedRef.current
      ) {
        setError(
          err
            ?.response
            ?.data
            ?.message ||
            err.message ||
            "Login failed"
        );
      }

    } finally {
      if (
        mountedRef.current
      ) {
        setLoading(
          false
        );
      }
    }
  }

  /* =====================================
     UI
  ===================================== */

  const isArabic = typeof document !== "undefined" && document.documentElement.dir === "rtl";

  return (
    <div className="min-h-screen bg-slate-950 text-white grid lg:grid-cols-2 overflow-hidden">

      {/* LEFT */}

      <div className="hidden lg:flex relative items-center justify-center p-10 border-e border-white/10">

        <div className="absolute inset-0 bg-gradient-to-br from-indigo-700/20 via-transparent to-violet-700/20" />

        <div className="relative z-10 max-w-md">

          <div className="flex items-center gap-4 mb-8">

            <img
              src={logoOrDefault(logo)}
              alt="logo"
              className="w-20 h-20 rounded-3xl object-cover bg-white shrink-0"
              onError={(e) => {
                e.currentTarget.src = "/logo.png";
              }}
            />

            <div>
              <h1 className="text-3xl font-bold" dir="ltr">
                {company}
              </h1>

              <p className="text-slate-400 mt-1">
                {isArabic ? "منصة متكاملة لإدارة الأعمال والمبيعات" : "Premium ERP Platform"}
              </p>
            </div>

          </div>

          <div className="space-y-4">

            <Feature
              icon={<ShieldCheck size={18} />}
              title={isArabic ? "دخول آمن" : "Secure Access"}
              text={isArabic ? "مصادقة محمية وصلاحيات دقيقة لكل دور." : "Protected authentication & permissions."}
            />

            <Feature
              icon={<Sparkles size={18} />}
              title={isArabic ? "لوحة تحكم حديثة" : "Modern Dashboard"}
              text={isArabic ? "تحليلات مباشرة وتنبيهات ذكية للمخزون." : "Live analytics & smart alerts."}
            />

            <Feature
              icon={<CheckCircle2 size={18} />}
              title={isArabic ? "عمليات سريعة" : "Fast Operations"}
              text={isArabic ? "مبيعات ومشتريات ومخزون وعملاء في مكان واحد." : "Sales, purchases, inventory and CRM."}
            />

          </div>

          <LiveClock isArabic={isArabic} />

        </div>

      </div>

      {/* RIGHT */}

      <div className="flex items-center justify-center px-4 py-8">

        <form
          onSubmit={submit}
          className="w-full max-w-md rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl shadow-2xl p-8"
        >

          {/* MOBILE */}

          <div className="lg:hidden text-center mb-8">
            <img
              src={logoOrDefault(logo)}
              alt="logo"
              className="w-20 h-20 mx-auto rounded-3xl object-cover bg-white mb-4"
              onError={(e) => {
                e.currentTarget.src = "/logo.png";
              }}
            />

            <h1 className="text-2xl font-bold" dir="ltr">
              {company}
            </h1>
          </div>

          <div className="mb-8">
            <h2 className="text-3xl font-bold">
              {isArabic ? "مرحبًا بعودتك" : "Welcome Back"}
            </h2>

            <p className="text-slate-400 mt-2">
              {isArabic ? "سجّل الدخول للمتابعة" : "Sign in to continue"}
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-300 text-sm flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* WORKSPACE SLUG (SAAS MODE) */}

          {saasMode && (
            <div className="mb-4">
              <label htmlFor="login-tenant-slug" className="text-sm text-slate-300 block mb-2">
                {isArabic ? "معرّف مساحة العمل (Workspace Slug)" : "Workspace Slug"}
              </label>

              <div className="h-12 rounded-2xl border border-white/10 bg-white/5 px-4 flex items-center gap-3 focus-within:border-indigo-400/70 focus-within:ring-2 focus-within:ring-indigo-500/20 transition">
                <input
                  id="login-tenant-slug"
                  dir="ltr"
                  value={tenantSlug}
                  onChange={(e) => setTenantSlug(e.target.value)}
                  placeholder="your-company"
                  className="bg-transparent border-0 shadow-none outline-none focus:outline-none focus:ring-0 focus:shadow-none focus-visible:outline-none h-full px-0 w-full"
                />
              </div>
            </div>
          )}

          {/* USERNAME */}

          <div className="mb-4">
            <label htmlFor="login-username" className="text-sm text-slate-300 block mb-2">
              {isArabic ? "اسم المستخدم" : "Username"}
            </label>

            <div className="h-12 rounded-2xl border border-white/10 bg-white/5 px-4 flex items-center gap-3 focus-within:border-indigo-400/70 focus-within:ring-2 focus-within:ring-indigo-500/20 transition">
              <User size={18} className="text-slate-400 shrink-0" />

              <input
                id="login-username"
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    passRef.current?.focus();
                  }
                }}
                placeholder={isArabic ? "أدخل اسم المستخدم" : "Enter username"}
                className="bg-transparent border-0 shadow-none outline-none focus:outline-none focus:ring-0 focus:shadow-none focus-visible:outline-none h-full px-0 w-full"
              />
            </div>
          </div>

          {/* PASSWORD */}

          <div className="mb-2">
            <label htmlFor="login-password" className="text-sm text-slate-300 block mb-2">
              {isArabic ? "كلمة المرور" : "Password"}
            </label>

            <div className="h-12 rounded-2xl border border-white/10 bg-white/5 px-4 flex items-center gap-3 focus-within:border-indigo-400/70 focus-within:ring-2 focus-within:ring-indigo-500/20 transition">
              <Lock size={18} className="text-slate-400 shrink-0" />

              <input
                id="login-password"
                ref={passRef}
                type={showPass ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                placeholder={isArabic ? "أدخل كلمة المرور" : "Enter password"}
                className="bg-transparent border-0 shadow-none outline-none focus:outline-none focus:ring-0 focus:shadow-none focus-visible:outline-none h-full px-0 w-full"
              />

              <button
                type="button"
                aria-label={showPass ? (isArabic ? "إخفاء كلمة المرور" : "Hide password") : (isArabic ? "إظهار كلمة المرور" : "Show password")}
                onClick={() => setShowPass(!showPass)}
                className="text-slate-400 hover:text-white shrink-0"
              >
                {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {capsLock && (
            <p className="text-amber-400 text-xs mb-4">
              {isArabic ? "زر Caps Lock مُفعّل" : "Caps Lock is ON"}
            </p>
          )}

          {/* OPTIONS */}

          <div className="flex items-center justify-between gap-3 mb-6 mt-3 text-sm">
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="w-4 h-4 rounded accent-indigo-500 shrink-0"
              />
              <span className="whitespace-nowrap">
                {isArabic ? "تذكّر اسم المستخدم" : "Remember me"}
              </span>
            </label>

            <span className="text-xs text-slate-400 whitespace-nowrap">
              {isArabic ? "تسجيل دخول آمن" : "Secure Login"}
            </span>
          </div>

          {/* BUTTON */}

          <button
            type="submit"
            disabled={disabled}
            className="w-full h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white transition font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                {isArabic ? "جارٍ تسجيل الدخول..." : "Signing in..."}
              </>
            ) : (
              isArabic ? "تسجيل الدخول" : "Login"
            )}
          </button>

          {saasMode && (
            <div className="text-center mt-5">
              <Link to="/signup" className="text-xs text-indigo-300 hover:text-indigo-200 font-semibold">
                {isArabic
                  ? "ليس لديك حساب؟ أنشئ مساحة عمل مجانية لمدة 14 يوماً"
                  : "New here? Start your 14-day free SaaS trial"}
              </Link>
            </div>
          )}

          <div className="text-center text-xs text-slate-400 mt-6" dir="ltr">
            Magic Eye ERP v{APP_VERSION} Premium
          </div>

        </form>

      </div>

    </div>
  );
}
