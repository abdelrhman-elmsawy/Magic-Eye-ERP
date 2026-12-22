import {
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import {
  Bell,
  Moon,
  Sun,
  Languages,
  Sparkles,
  Menu,
  X,
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut
} from "lucide-react";
import { logoOrDefault } from "../utils/branding";
import GlobalSearch from "./GlobalSearch";
import BranchSelector from "./BranchSelector";
import { useNavigate } from "react-router-dom";
import { canAccess } from "../utils/permissions";
import { resolveAlertDestination } from "../../shared/alertNavigation.mjs";

export default function Topbar({
  user,
  products = [],
  installments = [],
  theme = "dark",
  setTheme,
  language = "en",
  setLanguage,
  branches = [],
  selectedBranchId = null,
  onBranchChange,
  canSwitchBranches = false,
  connected = true,
  refreshing = false,
  onRefresh,
  onToggleMenu,
  menuOpen = false,
  menuButtonRef,
  onPreferences,
  onLogout,
  onSelectSearchResult
}) {
  const navigate = useNavigate();
  const isArabic = language === "ar";
  const [company, setCompany] = useState("Magic Eye Store");
  const [logo, setLogo] = useState(logoOrDefault());
  const [showAlerts, setShowAlerts] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);

  const alertsRef = useRef(null);
  const userRef = useRef(null);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem("app_settings") || "{}");
      setCompany(s.company_name || s.companyName || "Magic Eye Store");
      setLogo(logoOrDefault(s.logo));
    } catch {}
  }, []);

  useEffect(() => {
    function closeAll(e) {
      if (alertsRef.current && !alertsRef.current.contains(e.target)) {
        setShowAlerts(false);
      }
      if (userRef.current && !userRef.current.contains(e.target)) {
        setShowUserMenu(false);
      }
    }

    function key(e) {
      if (e.key === "Escape") {
        setShowAlerts(false);
        setShowUserMenu(false);
      }
    }

    document.addEventListener("mousedown", closeAll);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", closeAll);
      document.removeEventListener("keydown", key);
    };
  }, []);

  const lowStock = useMemo(
    () =>
      products.filter(
        (x) => Number(x.quantity || 0) <= Number(x.min_quantity || 3)
      ),
    [products]
  );

  const activeInstallments = useMemo(
    () => installments.filter((x) => Number(x.remaining || 0) > 0),
    [installments]
  );

  const alerts = useMemo(
    () => [
      ...lowStock.map((x) => ({
        id: `stock-${x.id}`,
        type: "stock",
        title: isArabic ? "مخزون منخفض" : "Low Stock",
        text: x.name,
        searchQuery: x.name
      })),
      ...activeInstallments.slice(0, 5).map((x) => ({
        id: `installment-${x.id}`,
        type: "finance",
        title: isArabic ? "قسط مستحق" : "Pending Installment",
        text: x.customer_name,
        searchQuery: x.customer_name
      }))
    ],
    [lowStock, activeInstallments, isArabic]
  );

  const initials = (user?.username || "U").charAt(0).toUpperCase();
  const unread = alerts.length;

  function openAlert(alert) {
    const destination = resolveAlertDestination(alert);
    if (!destination || !canAccess(user?.role, destination.route)) return;

    navigate(`/${destination.route}`, {
      state: { globalSearchQuery: destination.searchQuery }
    });
    setShowAlerts(false);
  }

  return (
    <header className="app-topbar app-surface app-topbar-compact relative z-30">
      <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5">

        {/* START: Mobile menu + Welcome + Branch + Connection */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={onToggleMenu}
            aria-label={isArabic ? (menuOpen ? "إغلاق القائمة" : "فتح القائمة") : (menuOpen ? "Close navigation" : "Open navigation")}
            aria-expanded={menuOpen}
            aria-controls="app-sidebar-nav"
            className="lg:hidden app-icon-btn"
          >
            {menuOpen ? <X size={17} /> : <Menu size={17} />}
          </button>

          <img
            src={logoOrDefault(logo)}
            alt={company}
            className="hidden sm:block w-9 h-9 rounded-xl object-cover shrink-0"
          />

          <div className="min-w-0 hidden md:block">
            <div className="app-topbar-title truncate font-bold text-sm leading-tight">
              {isArabic ? `مرحبًا، ${user?.username || ""}` : `Hi, ${user?.username || ""}`}
            </div>
            <div className="app-topbar-sub truncate text-[11px] leading-tight">
              {company}
            </div>
          </div>

          {branches.length > 0 && (
            <div className="app-branch-pill hidden sm:flex items-center gap-1.5 rounded-xl px-2.5 h-9 shrink-0">
              <span className="text-[11px] app-topbar-sub whitespace-nowrap">
                {isArabic ? "الفرع" : "Branch"}
              </span>
              <BranchSelector
                branches={branches}
                value={selectedBranchId}
                onChange={onBranchChange}
                disabled={!canSwitchBranches || branches.length < 2}
                language={language}
              />
            </div>
          )}

          <div
            className={`h-9 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-semibold shrink-0 whitespace-nowrap ${
              connected
                ? "app-status-online"
                : "app-status-offline"
            }`}
            title={connected ? (isArabic ? "الخادم متصل" : "Server connected") : (isArabic ? "انقطع الاتصال" : "Disconnected")}
          >
            {connected ? <Wifi size={13} /> : <WifiOff size={13} />}
            <span className="hidden xl:inline">{isArabic ? (connected ? "متصل" : "غير متصل") : (connected ? "Online" : "Offline")}</span>
          </div>

          {refreshing && (
            <span className="hidden xl:inline-flex items-center gap-1 text-[11px] app-topbar-sub whitespace-nowrap">
              <RefreshCw size={12} className="animate-spin" />
              {isArabic ? "مزامنة..." : "Syncing..."}
            </span>
          )}
        </div>

        {/* CENTER: Global Search */}
        <div className="flex-1 min-w-[180px] max-w-md order-3 lg:order-2 w-full lg:w-auto">
          <GlobalSearch
            language={language}
            onSelect={onSelectSearchResult}
          />
        </div>

        {/* END: Quick Actions */}
        <div className="flex items-center gap-1.5 shrink-0 order-2 lg:order-3">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              aria-label={isArabic ? "تحديث البيانات" : "Refresh data"}
              title={isArabic ? "تحديث البيانات" : "Refresh data"}
              className="app-icon-btn"
            >
              <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
            </button>
          )}

          <button
            onClick={() => setTheme?.(theme === "dark" ? "light" : "dark")}
            type="button"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="app-icon-btn"
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <button
            onClick={() => setLanguage?.(language === "ar" ? "en" : "ar")}
            type="button"
            aria-label={isArabic ? "Switch to English" : "التبديل إلى العربية"}
            title={isArabic ? "Switch to English" : "التبديل إلى العربية"}
            className="app-icon-btn"
          >
            <Languages size={16} />
          </button>

          {/* ALERTS */}
          <div ref={alertsRef} className="relative">
            <button
              onClick={() => setShowAlerts(!showAlerts)}
              type="button"
              aria-label={isArabic ? "الإشعارات" : "Notifications"}
              aria-expanded={showAlerts}
              className="app-icon-btn relative"
            >
              <Bell size={16} />
              {unread > 0 && (
                <span className="absolute -top-1 -end-1 min-w-[17px] h-[17px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold grid place-items-center">
                  {unread}
                </span>
              )}
            </button>

            {showAlerts && (
              <div className="app-popover absolute end-0 top-11 w-80 rounded-2xl p-3 z-50">
                <div className="font-semibold text-sm mb-2.5">
                  {isArabic ? "الإشعارات" : "Notifications"}
                </div>

                <div className="space-y-2 max-h-72 overflow-auto">
                  {alerts.length ? (
                    alerts.map((a, i) => {
                      const destination = resolveAlertDestination(a);
                      const canOpen = Boolean(
                        destination && canAccess(user?.role, destination.route)
                      );

                      return (
                        <div key={a.id || i} className="app-popover-item rounded-xl p-2.5">
                          <div className="font-medium text-xs">{a.title}</div>
                          <div className="text-xs app-topbar-sub mt-0.5 truncate">{a.text}</div>
                          {canOpen && (
                            <button
                              type="button"
                              onClick={() => openAlert(a)}
                              className="mt-1.5 text-xs font-semibold text-indigo-400 hover:underline"
                            >
                              {isArabic ? "فتح السجل" : "Open record"}
                            </button>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-xs app-topbar-sub py-4 text-center">
                      {isArabic ? "لا توجد تنبيهات" : "No alerts"}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* USER MENU */}
          <div ref={userRef} className="relative">
            <button
              type="button"
              onClick={() => setShowUserMenu(!showUserMenu)}
              aria-label={isArabic ? "قائمة المستخدم" : "User menu"}
              aria-expanded={showUserMenu}
              className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-bold text-sm flex items-center justify-center shrink-0 hover:bg-indigo-500"
            >
              {initials}
            </button>

            {showUserMenu && (
              <div className="app-popover absolute end-0 top-11 w-56 rounded-2xl p-2.5 z-50">
                <div className="px-2 py-1.5 border-b border-white/10 mb-1.5">
                  <div className="font-semibold text-sm truncate">{user?.username}</div>
                  <div className="text-xs app-topbar-sub capitalize">{user?.role}</div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (onPreferences) onPreferences();
                    else navigate("/preferences");
                    setShowUserMenu(false);
                  }}
                  className="app-popover-action w-full px-2.5 py-2 rounded-xl text-sm flex items-center gap-2 text-start"
                >
                  <Sparkles size={15} />
                  {isArabic ? "تفضيلاتي" : "Personal preferences"}
                </button>

                {onLogout && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowUserMenu(false);
                      onLogout();
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-sm flex items-center gap-2 text-start text-red-400 hover:bg-red-500/10 mt-1"
                  >
                    <LogOut size={15} />
                    {isArabic ? "تسجيل الخروج" : "Logout"}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

      </div>
    </header>
  );
}
