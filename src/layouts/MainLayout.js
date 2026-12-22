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

import api from "../api";

import {
  useToast
} from "../context/ToastContext";

import Sidebar from "../components/Sidebar";
import SkipLink from "../components/ui/SkipLink";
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
    <div className="app-shell h-screen flex overflow-hidden">

      <SkipLink language={language} targetId="main-content" />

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

      <main id="main-content" tabIndex={-1} aria-label={language === "ar" ? "المحتوى الرئيسي" : "Main content"} className="app-main flex-1 min-w-0 h-screen overflow-x-hidden overflow-y-auto px-4 pb-6 pt-3 md:px-6 md:pt-4">

        {/* COMPACT TOPBAR (Merged Mobile Trigger + Branch + Online + Welcome + Search + Actions) */}

        <Topbar
          user={user}
          products={stats.products}
          installments={stats.installments}
          theme={theme}
          setTheme={setTheme}
          language={language}
          setLanguage={setLanguage}
          branches={branchResolvedForUser ? branches : []}
          selectedBranchId={selectedBranchId}
          onBranchChange={handleBranchChange}
          canSwitchBranches={canSwitchBranches}
          connected={connected}
          refreshing={refreshing}
          onRefresh={refreshNow}
          onToggleMenu={toggleMenu}
          menuOpen={menuOpen}
          menuButtonRef={menuButtonRef}
          onPreferences={() => navigate("/preferences")}
          onLogout={logout}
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
