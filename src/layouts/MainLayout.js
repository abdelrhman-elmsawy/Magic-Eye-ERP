import {
  lazy,
  Suspense,
  useMemo,
  useState,
  useCallback,
  useEffect,
  useRef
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
import BranchSelector from "../components/BranchSelector";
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
  const menuButtonRef = useRef(null);

  const [invoice, setInvoice] =
    useState(null);

  const role = String(user?.role || "").trim().toLowerCase();
  const canSwitchBranches = role === "owner" || role === "superadmin";
  const userContextKey = `${user?.id ?? "anonymous"}:${role}`;

  const [branches, setBranches] = useState([]);
  const [selectedBranchId, setSelectedBranchId] = useState(null);
  const [branchResolvedForUser, setBranchResolvedForUser] = useState("");

  useEffect(() => {
    let cancelled = false;

    setBranches([]);
    setSelectedBranchId(null);
    setBranchResolvedForUser("");

    api.get("/branches")
      .then((response) => {
        if (cancelled) return;

        const rows = Array.isArray(response?.data?.data)
          ? response.data.data
          : [];
        const activeBranches = rows
          .filter((item) =>
            Number(item?.is_active) === 1 &&
            Number.isSafeInteger(Number(item?.id)) &&
            Number(item.id) > 0
          )
          .map((item) => ({
            ...item,
            id: Number(item.id)
          }));

        const assignedBranchId = Number(user?.branch_id ?? user?.branchId);
        let savedBranchId = null;
        try {
          savedBranchId = Number(localStorage.getItem("selected_branch_id"));
        } catch {}

        const isActive = (id) =>
          activeBranches.some((item) => item.id === id);

        const selectedId = canSwitchBranches
          ? (
              isActive(savedBranchId)
                ? savedBranchId
                : (isActive(assignedBranchId)
                    ? assignedBranchId
                    : (activeBranches[0]?.id ?? null))
            )
          : (
              activeBranches.length === 1
                ? activeBranches[0].id
                : null
            );

        setBranches(activeBranches);
        setSelectedBranchId(selectedId);

        try {
          if (canSwitchBranches && selectedId) {
            localStorage.setItem("selected_branch_id", String(selectedId));
          } else {
            localStorage.removeItem("selected_branch_id");
          }
        } catch {}

        setBranchResolvedForUser(userContextKey);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Branch access load failed:", error);
        setBranches([]);
        setSelectedBranchId(null);
        setBranchResolvedForUser(userContextKey);
        showToast?.("Unable to load your branch access", "error");
      });

    return () => {
      cancelled = true;
    };
  }, [userContextKey, showToast]);

  const branchReady = branchResolvedForUser === userContextKey;

  const handleBranchChange = useCallback((nextBranchId) => {
    const id = Number(nextBranchId);
    if (!canSwitchBranches || !branches.some((item) => item.id === id)) return;

    try {
      localStorage.setItem("selected_branch_id", String(id));
    } catch {}
    setSelectedBranchId(id);
  }, [branches, canSwitchBranches]);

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
    showToast,
    selectedBranchId,
    branchReady && selectedBranchId !== null
  );

  useSocketSync(
    loadAll,
    setConnected,
    branchReady ? selectedBranchId : null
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
          localStorage.removeItem(
            "selected_branch_id"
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

  const handleSearchSelect = useCallback((targetPage, searchQuery) => {
    navigate(`/${targetPage}`, {
      state: { globalSearchQuery: searchQuery }
    });
  }, [navigate]);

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
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    }, []);

  /* =====================================
     UI
  ===================================== */

  return (
    <div className="app-shell min-h-screen flex overflow-hidden">

      <a className="app-skip-link" href="#main-content">
        {language === "ar" ? "تخطي إلى المحتوى الرئيسي" : "Skip to main content"}
      </a>

      {/* SIDEBAR */}

      <Sidebar
          user={user}
          language={language}
          logout={logout}
          mobileOpen={menuOpen}
          onMobileOpenChange={setMenuOpen}
          onClose={closeMenu}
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

      {/* CONTENT */}

      <main id="main-content" tabIndex={-1} aria-label={language === "ar" ? "المحتوى الرئيسي" : "Main content"} className="app-main flex-1 overflow-x-hidden overflow-y-auto p-4 md:p-6">

        {/* MOBILE TOPBAR */}

        <div className="flex items-center justify-between mb-4 lg:hidden">

          <button
            ref={menuButtonRef}
            type="button"
            onClick={toggleMenu}
            aria-label={language === "ar" ? (menuOpen ? "إغلاق القائمة" : "فتح القائمة") : (menuOpen ? "Close navigation" : "Open navigation")}
            aria-expanded={menuOpen}
            aria-controls="app-sidebar-nav"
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

        <div className="mb-4 flex gap-3 flex-wrap items-center">
          {branchResolvedForUser && branches.length > 0 && (
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2">
              <span className="text-sm text-slate-400">
                {language === "ar" ? "الفرع" : "Branch"}
              </span>
              <BranchSelector
                branches={branches}
                value={selectedBranchId}
                onChange={handleBranchChange}
                disabled={!canSwitchBranches || branches.length < 2}
                language={language}
              />
            </div>
          )}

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
          onSelectSearchResult={handleSearchSelect}
        />

        {/* CONTENT */}

        <div className="app-route-content mt-6">

          {!branchResolvedForUser || (loading && selectedBranchId !== null) ? (
            <div className="grid gap-4">

              <div className="h-32 rounded-3xl bg-white/5 animate-pulse" />

              <div className="h-40 rounded-3xl bg-white/5 animate-pulse" />

              <div className="h-52 rounded-3xl bg-white/5 animate-pulse" />

            </div>
          ) : !selectedBranchId ? (
            <div className="app-surface rounded-2xl p-6 border border-amber-500/20">
              <h2 className="font-semibold text-lg mb-2">
                {language === "ar" ? "لا يوجد فرع نشط متاح" : "No active branch is available"}
              </h2>
              <p className="text-sm text-slate-400">
                {language === "ar"
                  ? "يجب إسناد حسابك إلى فرع نشط بواسطة المالك قبل تحميل بيانات التشغيل."
                  : "An owner must assign your account to an active branch before operational data can load."}
              </p>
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
                  branchId={selectedBranchId}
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
