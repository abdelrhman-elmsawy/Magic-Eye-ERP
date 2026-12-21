import {
  useEffect,
  useMemo,
  useRef,
  useState,
  memo
} from "react";

import {
  Bell,
  Moon,
  Sun,
  Wallet,
  Boxes,
  Users,
  AlertTriangle,
  Clock3,
  Languages,
  Sparkles,
  TrendingUp,
  Activity,
  CheckCircle2,
} from "lucide-react";
import { logoOrDefault } from "../utils/branding";
import GlobalSearch from "./GlobalSearch";
import { useNavigate } from "react-router-dom";
import { canAccess } from "../utils/permissions";
import { resolveAlertDestination } from "../../shared/alertNavigation.mjs";

const Stat = memo(function Stat({
  icon,
  value,
  label
}) {
  return (
    <div className="app-mini-stat">
      <div className="flex items-center gap-3">
        <div>{icon}</div>

        <div className="min-w-0">
          <div className="app-mini-stat__value font-bold truncate">
            {value}
          </div>

          <div className="app-mini-stat__label text-xs truncate">
            {label}
          </div>
        </div>
      </div>
    </div>
  );
});

const LiveClock =
  memo(function LiveClock({ language = "en" }) {
    const [now, setNow] =
      useState(
        new Date()
      );

    useEffect(() => {
      const t =
        setInterval(
          () =>
            setNow(
              new Date()
            ),
          1000
        );

      return () =>
        clearInterval(
          t
        );
    }, []);

    return (
      <Stat
        icon={
          <Clock3 size={16} />
        }
        value={now.toLocaleTimeString(language === "ar" ? "ar-EG" : "en-US")}
        label={now.toLocaleDateString(language === "ar" ? "ar-EG" : "en-US")}
      />
    );
  });

export default function Topbar({
  user,
  revenue = 0,
  products = [],
  installments = [],
  users = [],
  theme = "dark",
  setTheme,
  language = "en",
  setLanguage,
  onPreferences,
  onSelectSearchResult
}) {
  const navigate = useNavigate();
  const [company, setCompany] =
    useState(
      "Magic Eye Store"
    );

  const [logo, setLogo] =
    useState(logoOrDefault());

  const [showAlerts, setShowAlerts] =
    useState(false);

  const [showUserMenu, setShowUserMenu] =
    useState(false);

  const alertsRef =
    useRef(null);

  const userRef =
    useRef(null);

  /* ========================= */

  useEffect(() => {
    try {
      const s =
        JSON.parse(
          localStorage.getItem(
            "app_settings"
          ) || "{}"
        );

      setCompany(
        s.company_name ||
          s.companyName ||
          "Magic Eye Store"
      );

      setLogo(
        logoOrDefault(s.logo)
      );
    } catch {}
  }, []);

  useEffect(() => {
    function closeAll(e) {
      if (
        alertsRef.current &&
        !alertsRef.current.contains(
          e.target
        )
      ) {
        setShowAlerts(
          false
        );
      }

      if (
        userRef.current &&
        !userRef.current.contains(
          e.target
        )
      ) {
        setShowUserMenu(
          false
        );
      }

    }

    function key(e) {
      if (
        e.key ===
        "Escape"
      ) {
        setShowAlerts(
          false
        );
        setShowUserMenu(
          false
        );
      }
    }

    document.addEventListener(
      "mousedown",
      closeAll
    );

    document.addEventListener(
      "keydown",
      key
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        closeAll
      );

      document.removeEventListener(
        "keydown",
        key
      );
    };
  }, []);

  /* ========================= */

  const lowStock =
    useMemo(
      () =>
        products.filter(
          (x) =>
            Number(
              x.quantity || 0
            ) <=
            Number(
              x.min_quantity || 3
            )
        ),
      [products]
    );

  const activeInstallments =
    useMemo(
      () =>
        installments.filter(
          (x) =>
            Number(
              x.remaining || 0
            ) > 0
        ),
      [installments]
    );

  const alerts =
    useMemo(
      () => [
        ...lowStock.map(
          (x) => ({
            id: `stock-${x.id}`,
            type: "stock",
            title:
              "Low Stock",
            text:
              x.name,
            searchQuery: x.name
          })
        ),
        ...activeInstallments
          .slice(0, 5)
          .map((x) => ({
            id: `installment-${x.id}`,
            type: "finance",
            title:
              "Pending Installment",
            text:
              x.customer_name,
            searchQuery: x.customer_name
          }))
      ],
      [
        lowStock,
        activeInstallments
      ]
    );

  function money(v) {
    return (
      Number(
        v || 0
      ).toLocaleString() +
      " EGP"
    );
  }

  const initials =
    (
      user?.username ||
      "U"
    )
      .charAt(0)
      .toUpperCase();

  const unread =
    alerts.length;

  function openAlert(alert) {
    const destination = resolveAlertDestination(alert);
    if (!destination || !canAccess(user?.role, destination.route)) return;

    navigate(`/${destination.route}`, {
      state: { globalSearchQuery: destination.searchQuery }
    });
    setShowAlerts(false);
  }

  return (
    <div className="app-topbar space-y-4 relative">

      {/* HEADER */}

      <div className="app-surface app-topbar-card">
        <div className="grid xl:grid-cols-3 gap-4 items-center">

          {/* LEFT */}

          <div className="flex items-center gap-3 min-w-0">

            {logo ? (
              <img
                src={logoOrDefault(logo)}
                alt="logo"
                className="w-12 h-12 rounded-2xl object-cover"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-indigo-600 grid place-items-center font-bold">
                M
              </div>
            )}

            <div className="min-w-0">
              <p className="text-sm text-slate-400">
                {language === "ar" ? "مرحبًا بعودتك" : "Welcome back"}
              </p>

              <h2 className="font-bold text-lg truncate">
                {user?.username}
              </h2>

              <p className="text-xs text-slate-500 truncate">
                {company}
              </p>
            </div>

          </div>

          {/* GLOBAL SEARCH */}

          <GlobalSearch
            language={language}
            onSelect={onSelectSearchResult}
          />

          {/* RIGHT */}

          <div className="flex justify-end gap-2">

            <button
              onClick={() =>
                setTheme?.(
                  theme ===
                    "dark"
                    ? "light"
                    : "dark"
                )
              }
              type="button"
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5"
            >
              {theme ===
              "dark" ? (
                <Sun size={18} className="shrink-0" />
              ) : (
                <Moon size={18} className="shrink-0" />
              )}
            </button>

            <button
              onClick={() => setLanguage?.(language === "ar" ? "en" : "ar")}
              type="button"
              aria-label={language === "ar" ? "Switch to English" : "التبديل إلى العربية"}
              title={language === "ar" ? "Switch to English" : "التبديل إلى العربية"}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5"
            >
              <Languages size={18} className="shrink-0" />
            </button>

            {/* ALERTS */}

            <div
              ref={
                alertsRef
              }
              className="relative"
            >
              <button
                onClick={() =>
                  setShowAlerts(
                    !showAlerts
                  )
                }
                type="button"
                aria-label="Notifications"
                aria-expanded={showAlerts}
                className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5"
              >
                <Bell size={18} className="shrink-0" />

                {unread >
                  0 && (
                  <span className="absolute top-0 right-0 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-[10px] grid place-items-center">
                    {unread}
                  </span>
                )}
              </button>

              {showAlerts && (
                <div className="absolute right-0 top-14 w-80 rounded-3xl border border-white/10 bg-slate-900 p-3 z-50">

                  <div className="font-semibold mb-3">
                    Notifications
                  </div>

                  <div className="space-y-2 max-h-80 overflow-auto">

                    {alerts.length ? (
                      alerts.map((a, i) => {
                        const destination = resolveAlertDestination(a);
                        const canOpen = Boolean(
                          destination && canAccess(user?.role, destination.route)
                        );

                        return (
                          <div
                            key={a.id || i}
                            className="rounded-2xl bg-white/5 p-3"
                          >
                            <div className="font-medium text-sm">{a.title}</div>
                            <div className="text-xs text-slate-400 mt-1">{a.text}</div>
                            {canOpen && (
                              <button
                                type="button"
                                onClick={() => openAlert(a)}
                                className="mt-2 text-xs font-semibold text-indigo-300 hover:text-indigo-200"
                              >
                                {language === "ar" ? "فتح السجل" : "Open record"}
                              </button>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-sm text-slate-400">
                        No alerts
                      </div>
                    )}

                  </div>

                </div>
              )}
            </div>

            {/* USER */}

            <div
              ref={userRef}
              className="relative"
            >
              <button
                onClick={() =>
                  setShowUserMenu(
                    !showUserMenu
                  )
                }
                className="w-11 h-11 rounded-2xl bg-indigo-600 text-white font-bold"
              >
                {initials}
              </button>

              {showUserMenu && (
                <div className="absolute right-0 top-14 w-64 rounded-3xl border border-white/10 bg-slate-900 p-3 z-50">

                  <div className="font-semibold">
                    {user?.username}
                  </div>

                  <div className="text-xs text-slate-400">
                    {user?.role}
                  </div>

                  <div className="mt-3 space-y-1">

                    <button
                      type="button"
                      onClick={() => {
                        if (onPreferences) onPreferences();
                        else navigate("/preferences");
                        setShowUserMenu(false);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-white/5 text-sm flex gap-2"
                    >
                      <Sparkles size={15} />
                      {language === "ar" ? "تفضيلاتي" : "Personal preferences"}
                    </button>

                  </div>

                </div>
              )}
            </div>

          </div>

        </div>
      </div>

      {/* STATS */}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">

        <Stat
          icon={
            <Wallet size={16} />
          }
          value={money(
            revenue
          )}
          label="Revenue"
        />

        <Stat
          icon={
            <Boxes size={16} />
          }
          value={
            products.length
          }
          label="Products"
        />

        <Stat
          icon={
            <Users size={16} />
          }
          value={
            users.length
          }
          label="Users"
        />

        <Stat
          icon={
            <AlertTriangle size={16} />
          }
          value={
            lowStock.length
          }
          label="Low Stock"
        />

        <LiveClock language={language} />

      </div>

      {/* STATUS */}

      <div className="grid md:grid-cols-3 gap-3">

        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm flex items-center gap-2">
          <CheckCircle2 size={16} />
          {language === "ar" ? "النظام يعمل جيدًا" : "System Healthy"}
        </div>

        <div className="rounded-2xl border border-indigo-500/20 bg-indigo-500/10 px-4 py-3 text-sm flex items-center gap-2">
          <TrendingUp size={16} />
          {language === "ar" ? "النشاط التجاري ينمو" : "Business Growing"}
        </div>

        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm flex items-center gap-2">
          <Activity size={16} />
          {language === "ar" ? `${activeInstallments.length} أقساط نشطة` : `${activeInstallments.length} Active Installments`}
        </div>

      </div>

    </div>
  );
}
