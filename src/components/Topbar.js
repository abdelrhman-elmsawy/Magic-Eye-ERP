import {
  useEffect,
  useMemo,
  useRef,
  useState,
  memo
} from "react";

import {
  Search,
  Bell,
  Moon,
  Sun,
  Wallet,
  Boxes,
  Users,
  AlertTriangle,
  Clock3,
  ShieldCheck,
  UserCircle2,
  Sparkles,
  TrendingUp,
  Activity,
  X,
  CheckCircle2,
  ChevronRight
} from "lucide-react";
import { logoOrDefault } from "../utils/branding";

const Stat = memo(function Stat({
  icon,
  value,
  label
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
      <div className="flex items-center gap-3">
        <div>{icon}</div>

        <div className="min-w-0">
          <div className="font-bold truncate">
            {value}
          </div>

          <div className="text-xs text-slate-400 truncate">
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
  onProfile,
  onSecurity,
  onPreferences
}) {
  const [company, setCompany] =
    useState(
      "Magic Eye Store"
    );

  const [logo, setLogo] =
    useState(logoOrDefault());

  const [search, setSearch] =
    useState("");

  const [showAlerts, setShowAlerts] =
    useState(false);

  const [showUserMenu, setShowUserMenu] =
    useState(false);

  const alertsRef =
    useRef(null);

  const userRef =
    useRef(null);

  const searchRef =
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

      if (
        searchRef.current &&
        !searchRef.current.contains(
          e.target
        )
      ) {
        setSearch("");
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
        setSearch("");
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
            title:
              "Low Stock",
            text:
              x.name
          })
        ),
        ...activeInstallments
          .slice(0, 5)
          .map((x) => ({
            title:
              "Pending Installment",
            text:
              x.customer_name
          }))
      ],
      [
        lowStock,
        activeInstallments
      ]
    );

  const results =
    useMemo(() => {
      if (
        !search.trim()
      )
        return [];

      const q =
        search.toLowerCase();

      return products
        .filter(
          (x) =>
            (
              x.name || ""
            )
              .toLowerCase()
              .includes(q) ||
            (
              x.sku || ""
            )
              .toLowerCase()
              .includes(q) ||
            (
              x.barcode ||
              ""
            )
              .toLowerCase()
              .includes(q)
        )
        .slice(0, 6);
    }, [
      search,
      products
    ]);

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

  return (
    <div className="space-y-4 relative">

      {/* HEADER */}

      <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
        <div className="grid xl:grid-cols-3 gap-4 items-center">

          {/* LEFT */}

          <div className="flex items-center gap-3 min-w-0">

            {logo ? (
              <img
                src={logo}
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

          {/* SEARCH */}

          <div
            ref={
              searchRef
            }
            className="relative"
          >
            <Search
              size={16}
              className="absolute left-3 top-3.5 text-slate-400"
            />

            <input
              value={search}
              onChange={(e) =>
                setSearch(
                  e.target.value
                )
              }
              placeholder="Search products..."
              className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 pl-10 pr-10"
            />

            {search && (
              <button
                onClick={() =>
                  setSearch("")
                }
                className="absolute right-3 top-3"
              >
                <X size={15} />
              </button>
            )}

            {search &&
              results.length >
                0 && (
                <div className="absolute z-50 top-12 left-0 right-0 rounded-2xl border border-white/10 bg-slate-900 p-2">

                  {results.map(
                    (
                      item
                    ) => (
                      <button
                        key={
                          item.id
                        }
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/5"
                      >
                        <div className="font-medium">
                          {
                            item.name
                          }
                        </div>

                        <div className="text-xs text-slate-400 flex justify-between">
                          <span>
                            Qty:{" "}
                            {
                              item.quantity
                            }
                          </span>

                          <ChevronRight size={14} />
                        </div>
                      </button>
                    )
                  )}

                </div>
              )}
          </div>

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
                      alerts.map(
                        (
                          a,
                          i
                        ) => (
                          <div
                            key={i}
                            className="rounded-2xl bg-white/5 p-3"
                          >
                            <div className="font-medium text-sm">
                              {
                                a.title
                              }
                            </div>

                            <div className="text-xs text-slate-400 mt-1">
                              {
                                a.text
                              }
                            </div>
                          </div>
                        )
                      )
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
                      onClick={
                        onProfile
                      }
                      className="w-full px-3 py-2 rounded-xl hover:bg-white/5 text-sm flex gap-2"
                    >
                      <UserCircle2 size={15} />
                      Profile
                    </button>

                    <button
                      onClick={
                        onSecurity
                      }
                      className="w-full px-3 py-2 rounded-xl hover:bg-white/5 text-sm flex gap-2"
                    >
                      <ShieldCheck size={15} />
                      Security
                    </button>

                    <button
                      onClick={
                        onPreferences
                      }
                      className="w-full px-3 py-2 rounded-xl hover:bg-white/5 text-sm flex gap-2"
                    >
                      <Sparkles size={15} />
                      Preferences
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
