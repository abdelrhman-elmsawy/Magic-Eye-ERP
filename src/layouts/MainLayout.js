import {
  lazy,
  Suspense,
  useMemo,
  useState,
  useCallback
} from "react";

import {
  useNavigate,
  useLocation
} from "react-router-dom";

import {
  Menu,
  X,
  LogOut,
  RefreshCw,
  Wifi,
  WifiOff
} from "lucide-react";

import api from "../api";

import {
  useToast
} from "../context/ToastContext";

import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";
import ThermalInvoice from "../components/ThermalInvoice";
import ErrorBoundary from "../components/ErrorBoundary";

import useAppData from "../hooks/useAppData";
import useSocketSync from "../hooks/useSocketSync";
import useCrudActions from "../hooks/useCrudActions";

/* =====================================
   LAZY ROUTES
===================================== */

const AppRoutes =
  lazy(() =>
    import(
      "../routes/AppRoutes"
    )
  );

/* =====================================
   COMPONENT
===================================== */

export default function MainLayout({
  user,
  setUser,
  theme,
  setTheme,
  language,
  setLanguage
}) {
  const navigate =
    useNavigate();

  const location =
    useLocation();

  const {
    showToast
  } = useToast();

  /* =====================================
     STATE
  ===================================== */

  const [menuOpen, setMenuOpen] =
    useState(false);

  const [invoice, setInvoice] =
    useState(null);

  /* =====================================
     DATA
  ===================================== */

  const {
    stats,
    loading,
    refreshing,
    connected,
    setConnected,
    loadAll
  } = useAppData(
    user,
    showToast
  );

  useSocketSync(
    loadAll,
    setConnected
  );

  const actions =
    useCrudActions(
      loadAll,
      showToast
    );

  /* =====================================
     LOGOUT
  ===================================== */

  const logout =
    useCallback(
      async () => {
        try {
          await api.post(
            "/auth/logout"
          );
        } catch (
          err
        ) {
          console.error(
            "Logout error:",
            err
          );
        }

        try {
          localStorage.removeItem(
            "user"
          );
          localStorage.removeItem(
            "token"
          );

          sessionStorage.clear();

        } catch {}

        setMenuOpen(false);

        setUser(null);

        navigate(
          "/login",
          {
            replace: true
          }
        );
      },
      [
        navigate,
        setUser
      ]
    );

  /* =====================================
     COMPUTED
  ===================================== */

  const revenue =
    useMemo(
      () =>
        stats.sales.reduce(
          (
            sum,
            item
          ) =>
            sum +
            Number(
              item.total ||
                0
            ),
          0
        ),
      [stats.sales]
    );

  const page =
    useMemo(() => {
      const path =
        location.pathname
          .split("/")[1];

      return (
        path ||
        "dashboard"
      );
    }, [
      location.pathname
    ]);

  /* =====================================
     ACTIONS
  ===================================== */

  const refreshNow =
    useCallback(() => {
      loadAll(true);
    }, [loadAll]);

  const toggleMenu =
    useCallback(() => {
      setMenuOpen(
        (v) => !v
      );
    }, []);

  const closeMenu =
    useCallback(() => {
      setMenuOpen(
        false
      );
    }, []);

  /* =====================================
     UI
  ===================================== */

  return (
    <div className="app-shell min-h-screen flex overflow-hidden">

      {/* MOBILE OVERLAY */}

      {menuOpen && (
        <div
          onClick={
            closeMenu
          }
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 lg:hidden"
        />
      )}

      {/* SIDEBAR */}

      <aside
        className={`app-sidebar-position fixed lg:static top-0 z-50 h-screen transition-transform duration-300 ${
          menuOpen
            ? "translate-x-0"
            : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <Sidebar
          user={user}
          language={language}
          logout={logout}
          page={page}
          setPage={(
            p
          ) => {
            navigate(
              "/" + p
            );

            closeMenu();
          }}
        />
      </aside>

      {/* CONTENT */}

      <main className="app-main flex-1 overflow-x-hidden overflow-y-auto p-4 md:p-6">

        {/* MOBILE TOPBAR */}

        <div className="flex items-center justify-between mb-4 lg:hidden">

          <button
            onClick={
              toggleMenu
            }
            className="w-11 h-11 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center"
          >
            {menuOpen ? (
              <X size={18} />
            ) : (
              <Menu size={18} />
            )}
          </button>

          <div className="flex gap-2">

            <button
              onClick={
                refreshNow
              }
              className="w-11 h-11 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center"
            >
              <RefreshCw
                size={18}
                className={
                  refreshing
                    ? "animate-spin"
                    : ""
                }
              />
            </button>

            <button
              onClick={
                logout
              }
              className="w-11 h-11 rounded-2xl bg-red-500/20 border border-red-500/20 flex items-center justify-center"
            >
              <LogOut size={18} />
            </button>

          </div>

        </div>

        {/* STATUS */}

        <div className="mb-4 flex gap-3 flex-wrap">

          <div className={`text-sm px-4 py-2 rounded-2xl border flex items-center gap-2 ${
            connected
              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300"
              : "bg-red-500/10 border-red-500/20 text-red-300"
          }`}>
            {connected ? (
              <>
                <Wifi size={14} />
                {language === "ar" ? "متصل" : "Online"}
              </>
            ) : (
              <>
                <WifiOff size={14} />
                {language === "ar" ? "غير متصل" : "Offline"}
              </>
            )}
          </div>

          {refreshing && (
            <div className="text-sm px-4 py-2 rounded-2xl bg-indigo-600/20 border border-indigo-500/20">
              {language === "ar" ? "جارٍ مزامنة أحدث البيانات..." : "Syncing latest data..."}
            </div>
          )}

        </div>

        {/* TOPBAR */}

        <Topbar
          user={user}
          revenue={revenue}
          products={
            stats.products
          }
          users={
            stats.users
          }
          installments={
            stats.installments
          }
          theme={theme}
          setTheme={
            setTheme
          }
          language={
            language
          }
          setLanguage={
            setLanguage
          }
        />

        {/* CONTENT */}

        <div className="app-route-content mt-6">

          {loading ? (
            <div className="grid gap-4">

              <div className="h-32 rounded-3xl bg-white/5 animate-pulse" />

              <div className="h-40 rounded-3xl bg-white/5 animate-pulse" />

              <div className="h-52 rounded-3xl bg-white/5 animate-pulse" />

            </div>
          ) : (
            <ErrorBoundary>

              <Suspense
                fallback={
                  <div className="grid gap-4">

                    <div className="h-32 rounded-3xl bg-white/5 animate-pulse" />

                    <div className="h-40 rounded-3xl bg-white/5 animate-pulse" />

                  </div>
                }
              >
                <AppRoutes
                  user={user}
                  stats={stats}
                  actions={actions}
                  setInvoice={
                    setInvoice
                  }
                  theme={theme}
                  setTheme={setTheme}
                  language={language}
                  setLanguage={setLanguage}
                />
              </Suspense>

            </ErrorBoundary>
          )}

        </div>

      </main>

      {/* INVOICE */}

      <ThermalInvoice
        open={!!invoice}
        invoice={invoice}
        onClose={() =>
          setInvoice(null)
        }
      />

    </div>
  );
}
