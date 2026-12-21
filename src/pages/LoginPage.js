import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import {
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

/* =====================================
   CLOCK
===================================== */

const LiveClock =
  memo(function LiveClock() {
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
        const h =
          time.getHours();

        if (h < 12)
          return "Good Morning";

        if (h < 18)
          return "Good Afternoon";

        return "Good Evening";
      }, [time]);

    return (
      <div className="mt-10 rounded-3xl border border-white/10 bg-white/5 p-5">

        <p className="text-sm text-slate-400">
          {greeting}
        </p>

        <h2 className="text-3xl font-bold mt-2">
          {time.toLocaleTimeString()}
        </h2>

        <p className="text-sm text-slate-500 mt-2">
          {time.toLocaleDateString()}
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
  setUser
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

            password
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

  return (
    <div className="min-h-screen bg-slate-950 text-white grid lg:grid-cols-2 overflow-hidden">

      {/* LEFT */}

      <div className="hidden lg:flex relative items-center justify-center p-10 border-r border-white/10">

        <div className="absolute inset-0 bg-gradient-to-br from-indigo-700/20 via-transparent to-violet-700/20" />

        <div className="relative z-10 max-w-md">

          <div className="flex items-center gap-4 mb-8">

            <img
              src={logoOrDefault(logo)}
              alt="logo"
              className="w-20 h-20 rounded-3xl object-cover bg-white"
              onError={(e) => {
                e.currentTarget.src = "/logo.png";
              }}
            />

            <div>

              <h1 className="text-3xl font-bold">
                {company}
              </h1>

              <p className="text-slate-400 mt-1">
                Premium ERP Platform
              </p>

            </div>

          </div>

          <div className="space-y-4">

            <Feature
              icon={
                <ShieldCheck size={18} />
              }
              title="Secure Access"
              text="Protected authentication & permissions."
            />

            <Feature
              icon={
                <Sparkles size={18} />
              }
              title="Modern Dashboard"
              text="Live analytics & smart alerts."
            />

            <Feature
              icon={
                <CheckCircle2 size={18} />
              }
              title="Fast Operations"
              text="Sales, purchases, inventory and CRM."
            />

          </div>

          <LiveClock />

        </div>

      </div>

      {/* RIGHT */}

      <div className="flex items-center justify-center px-4 py-8">

        <form
          onSubmit={
            submit
          }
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

            <h1 className="text-2xl font-bold">
              {company}
            </h1>

          </div>

          <div className="mb-8">

            <h2 className="text-3xl font-bold">
              Welcome Back
            </h2>

            <p className="text-slate-400 mt-2">
              Sign in to continue
            </p>

          </div>

          {error && (
            <div className="mb-5 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-300 text-sm flex gap-2">
              <AlertCircle size={16} />
              {error}
            </div>
          )}

          {/* USERNAME */}

          <div className="mb-4">

            <label className="text-sm text-slate-300 block mb-2">
              Username
            </label>

            <div className="h-12 rounded-2xl border border-white/10 bg-white/5 px-4 flex items-center gap-3">

              <User size={18} />

              <input
                autoFocus
                value={username}
                onChange={(e) =>
                  setUsername(
                    e.target.value
                  )
                }
                onKeyDown={(e) => {
                  if (
                    e.key ===
                    "Enter"
                  ) {
                    passRef.current?.focus();
                  }
                }}
                placeholder="Enter username"
                className="bg-transparent outline-none w-full"
              />

            </div>

          </div>

          {/* PASSWORD */}

          <div className="mb-2">

            <label className="text-sm text-slate-300 block mb-2">
              Password
            </label>

            <div className="h-12 rounded-2xl border border-white/10 bg-white/5 px-4 flex items-center gap-3">

              <Lock size={18} />

              <input
                ref={passRef}
                type={
                  showPass
                    ? "text"
                    : "password"
                }
                value={password}
                onChange={(e) =>
                  setPassword(
                    e.target.value
                  )
                }
                onKeyUp={(e) =>
                  setCapsLock(
                    e.getModifierState(
                      "CapsLock"
                    )
                  )
                }
                placeholder="Enter password"
                className="bg-transparent outline-none w-full"
              />

              <button
                type="button"
                onClick={() =>
                  setShowPass(
                    !showPass
                  )
                }
                className="text-slate-400 hover:text-white"
              >
                {showPass ? (
                  <EyeOff size={18} />
                ) : (
                  <Eye size={18} />
                )}
              </button>

            </div>

          </div>

          {capsLock && (
            <p className="text-amber-400 text-xs mb-4">
              Caps Lock is ON
            </p>
          )}

          {/* OPTIONS */}

          <div className="flex items-center justify-between mb-6 text-sm">

            <label className="flex items-center gap-2 text-slate-300">

              <input
                type="checkbox"
                checked={remember}
                onChange={(e) =>
                  setRemember(
                    e.target.checked
                  )
                }
              />

              Remember me

            </label>

            <span className="text-slate-500">
              Secure Login
            </span>

          </div>

          {/* BUTTON */}

          <button
            type="submit"
            disabled={disabled}
            className="w-full h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 transition font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2
                  size={18}
                  className="animate-spin"
                />
                Signing in...
              </>
            ) : (
              "Login"
            )}
          </button>

          <div className="text-center text-xs text-slate-500 mt-6">
            Magic Eye ERP v{APP_VERSION} Premium
          </div>

        </form>

      </div>

    </div>
  );
}
