import {
  useEffect,
  useMemo,
  useState,
  memo
} from "react";

import {
  LayoutDashboard,
  Package,
  Building2,
  ShoppingCart,
  ShoppingBag,
  Users,
  Truck,
  Shield,
  Bell,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  BarChart3,
  Sparkles,
  SlidersHorizontal,
  Crown,
  BookOpen,
  FileText,
  Warehouse,
  Landmark,
  Factory,
  X
} from "lucide-react";

import {
  canAccess
} from "../utils/permissions";
import { logoOrDefault } from "../utils/branding";
import { APP_VERSION } from "../utils/appVersion";

/* =====================================
   MENUS
===================================== */

const ALL_MENUS = [
  {
    key: "dashboard",
    label: "Dashboard",
    icon: <LayoutDashboard size={18} />
  },
  {
    key: "products",
    label: "Products",
    icon: <Package size={18} />
  },
  {
    key: "branches",
    label: "Branches",
    icon: <Building2 size={18} />
  },
  {
    key: "sales",
    label: "Sales",
    icon: <ShoppingCart size={18} />
  },
  {
    key: "purchases",
    label: "Purchases",
    icon: <ShoppingBag size={18} />
  },
  {
    key: "customers",
    label: "Customers",
    icon: <Users size={18} />
  },
  {
    key: "suppliers",
    label: "Suppliers",
    icon: <Truck size={18} />
  },
  {
    key: "installments",
    label: "Installments",
    icon: <CreditCard size={18} />
  },
  {
    key: "users",
    label: "Users",
    icon: <Shield size={18} />
  },
  {
    key: "alerts",
    label: "Alerts",
    icon: <Bell size={18} />
  },
  {
    key: "reports",
    label: "Reports",
    icon: <BarChart3 size={18} />
  },
  {
    key: "accounting",
    label: "Accounting",
    icon: <BookOpen size={18} />
  },
  {
    key: "documents",
    label: "Documents",
    icon: <FileText size={18} />
  },
  {
    key: "warehouses",
    label: "Warehouses",
    icon: <Warehouse size={18} />
  },
  {
    key: "finance-ops",
    label: "Finance Ops",
    icon: <Landmark size={18} />
  },
  {
    key: "manufacturing",
    label: "Manufacturing",
    icon: <Factory size={18} />
  },
  {
    key: "preferences",
    label: "Preferences",
    icon: <SlidersHorizontal size={18} />
  },
  {
    key: "settings",
    label: "Settings",
    icon: <Settings size={18} />
  },
  {
    key: "billing",
    accessPage: "settings",
    label: "Billing",
    icon: <Crown size={18} />
  },
  {
    key: "platform-admin",
    accessPage: "settings",
    label: "SaaS Admin",
    icon: <Sparkles size={18} />
  }
];

function getFirstAllowed(role) {
  return (
    ALL_MENUS.find(
      (x) =>
        canAccess(
          role,
          x.key
        )
    )?.key ||
    "dashboard"
  );
}

const MENU_GROUPS = [
  {
    key: "core",
    label: "Core",
    labelAr: "الأساسية",
    items: ["dashboard", "sales", "products", "customers"]
  },
  {
    key: "operations",
    label: "Operations",
    labelAr: "العمليات",
    items: ["purchases", "suppliers", "warehouses", "manufacturing", "documents"]
  },
  {
    key: "finance",
    label: "Finance",
    labelAr: "المالية",
    items: ["installments", "accounting", "finance-ops", "reports"]
  },
  {
    key: "system",
    label: "System",
    labelAr: "النظام",
    items: ["branches", "users", "alerts", "preferences", "settings", "billing", "platform-admin"]
  }
];

const AR_MENU_LABELS = {
  Dashboard: "لوحة التحكم",
  Products: "المنتجات",
  Branches: "الفروع",
  Sell: "بيع",
  Sales: "المبيعات",
  Purchases: "المشتريات",
  Customers: "العملاء",
  Suppliers: "الموردون",
  Installments: "الأقساط",
  Users: "المستخدمون",
  Alerts: "التنبيهات",
  Reports: "التقارير",
  Accounting: "المحاسبة",
  Documents: "المستندات",
  Warehouses: "المخازن",
  "Finance Ops": "الأصول والشيكات",
  Manufacturing: "التصنيع",
  Settings: "الإعدادات",
  Billing: "الاشتراك والفوترة",
  "SaaS Admin": "إدارة المنصة",
  Preferences: "تفضيلاتي"
};

/* =====================================
   ITEM
===================================== */

const Item = memo(function Item({
  item,
  active,
  collapsed,
  setPage,
  language = "en"
}) {
  const displayLabel = language === "ar" ? (AR_MENU_LABELS[item.label] || item.label) : item.label;
  return (
    <button
      type="button"
      onClick={() => setPage(item.key)}
      title={collapsed ? displayLabel : ""}
      aria-current={active ? "page" : undefined}
      className={`app-sidebar-item ${active ? "is-active" : ""}`}
    >
      <span className="shrink-0 flex items-center justify-center">{item.icon}</span>

      {!collapsed && (
        <span className="flex-1 text-start truncate font-medium text-[13.5px]">
          {displayLabel}
        </span>
      )}
    </button>
  );
});

/* =====================================
   MAIN
===================================== */

export default function Sidebar({
  page,
  setPage,
  user,
  logout,
  language = "en",
  mobileOpen = false,
  onMobileOpenChange = () => {},
  onClose
}) {
  const [collapsed, setCollapsed] =
    useState(false);


  const [busy, setBusy] =
    useState(false);

  const [company, setCompany] =
    useState(
      "Magic Eye Store"
    );

  const [logo, setLogo] =
    useState(logoOrDefault());

  const role =
    user?.role ||
    "staff";

  const isAdmin =
    [
      "admin",
      "owner",
      "superadmin"
    ].includes(role);

  const isOwner =
    ["owner", "superadmin"].includes(String(role).trim().toLowerCase());

  const initials =
    (
      user?.username ||
      "U"
    )
      .charAt(0)
      .toUpperCase();

  /* =====================================
     LOAD
  ===================================== */

  useEffect(() => {
    try {
      const saved =
        JSON.parse(
          localStorage.getItem(
            "app_settings"
          ) || "{}"
        );

      setCompany(
        saved.company_name ||
          "Magic Eye Store"
      );

      setLogo(
        logoOrDefault(saved.logo)
      );

      setCollapsed(
        localStorage.getItem(
          "sidebar_collapsed"
        ) === "true"
      );
    } catch {}
  }, []);

  useEffect(() => {
    localStorage.setItem(
      "sidebar_collapsed",
      collapsed
    );
  }, [collapsed]);

  useEffect(() => {
    if (!mobileOpen) return undefined;

    const firstItem = document.querySelector("#app-sidebar-nav nav button:not(:disabled)");
    firstItem?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose?.();
        return;
      }

      if (event.key === "Tab") {
        const drawer = document.getElementById("app-sidebar-nav");
        const focusable = [...(drawer?.querySelectorAll(
          'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
        ) || [])].filter((element) => element.getClientRects().length > 0);
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && (document.activeElement === first || !drawer.contains(document.activeElement))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !drawer.contains(document.activeElement))) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen, onClose]);

  useEffect(() => {
    const matched = ALL_MENUS.find((item) => item.key === page);
    const requiredPage = matched?.accessPage || page;
    if (
      !canAccess(
        role,
        requiredPage
      )
    ) {
      setPage(
        getFirstAllowed(
          role
        )
      );
    }
  }, [
    role,
    page,
    setPage
  ]);

  const menus =
    useMemo(() => {
      return ALL_MENUS.filter(
        (x) =>
          canAccess(
            role,
            x.accessPage || x.key
          )
      ).map((item) =>
        ["staff", "cashier"].includes(String(role).trim().toLowerCase()) &&
        item.key === "products"
          ? { ...item, label: "Sell" }
          : item
      );
    }, [role]);

  async function handleLogout() {
    const ok =
      window.confirm(
        "Logout now?"
      );

    if (!ok) return;

    setBusy(true);

    try {
      await logout?.();
    } finally {
      setBusy(false);
    }
  }

  const sidebarClass = `
    app-sidebar-panel fixed lg:static z-50 top-0 h-screen shrink-0
    flex flex-col overflow-hidden transition-all duration-300
    ${collapsed ? "w-[82px]" : "w-[258px]"}
    ${
      mobileOpen
        ? "translate-x-0 visible"
        : "max-lg:invisible max-lg:pointer-events-none lg:visible lg:translate-x-0 sidebar-closed-mobile"
    }
  `;

  const groupedMenus = useMemo(() => {
    const byKey = new Map(menus.map((m) => [m.key, m]));
    return MENU_GROUPS.map((group) => ({
      ...group,
      rows: group.items.map((k) => byKey.get(k)).filter(Boolean)
    })).filter((g) => g.rows.length > 0);
  }, [menus]);

  return (
    <>
      {/* MOBILE OVERLAY */}

      {mobileOpen && (
        <button
          type="button"
          aria-label={language === "ar" ? "إغلاق القائمة" : "Close navigation"}
          onClick={() => onClose?.()}
          className="app-sidebar-overlay lg:hidden fixed inset-0 bg-black/60 z-40 border-0 p-0"
        />
      )}

      <aside id="app-sidebar-nav" aria-label={language === "ar" ? "القائمة الرئيسية" : "Main navigation"} className={sidebarClass}>

        {/* HEADER */}

        <div className="p-3.5 shrink-0 border-b border-white/10">

          <div className={`flex items-center gap-2 ${
            collapsed
              ? "justify-center"
              : "justify-between"
          }`}>

            {!collapsed && (
              <div className="flex items-center gap-2.5 min-w-0">

                {logo ? (
                  <img
                    src={logoOrDefault(logo)}
                    alt="logo"
                    className="w-9 h-9 rounded-xl object-cover shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 grid place-items-center font-bold shrink-0">
                    M
                  </div>
                )}

                <div className="min-w-0 truncate">
                  <h2 className="font-bold text-sm truncate leading-tight">
                    {company}
                  </h2>

                  <p className="text-[11px] text-slate-400 truncate leading-tight mt-0.5">
                    {language === "ar" ? "نظام تخطيط موارد المؤسسة" : "ERP System"}
                  </p>
                </div>

              </div>
            )}

            <div className="flex gap-1.5 shrink-0">

              <button
                type="button"
                onClick={() => setCollapsed(!collapsed)}
                aria-label={language === "ar" ? (collapsed ? "توسيع القائمة" : "طي القائمة") : (collapsed ? "Expand sidebar" : "Collapse sidebar")}
                className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center"
              >
                {collapsed ? (
                  language === "ar" ? <ChevronLeft size={15} /> : <ChevronRight size={15} />
                ) : (
                  language === "ar" ? <ChevronRight size={15} /> : <ChevronLeft size={15} />
                )}
              </button>

              <button
                type="button"
                onClick={() => onClose?.()}
                aria-label={language === "ar" ? "إغلاق القائمة" : "Close navigation"}
                className="lg:hidden w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center"
              >
                <X size={15} />
              </button>

            </div>

          </div>

        </div>

        {/* USER */}

        {!collapsed && (
          <div className="px-3.5 pt-3 pb-2 shrink-0">

            <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5 flex items-center gap-2.5">

              <div className="w-9 h-9 rounded-xl bg-indigo-600 grid place-items-center font-bold text-sm shrink-0">
                {initials}
              </div>

              <div className="min-w-0">

                <p className="font-semibold text-sm truncate leading-tight">
                  {user?.username}
                </p>

                <div className="flex items-center gap-1.5 mt-0.5">

                  {isOwner ? (
                    <>
                      <Crown size={12} className="text-amber-400 shrink-0" />
                      <span className="text-[11px] text-amber-400 uppercase font-semibold">
                        {language === "ar" ? "المالك" : "Owner"}
                      </span>
                    </>
                  ) : isAdmin ? (
                    <>
                      <Shield size={12} className="text-indigo-300 shrink-0" />
                      <span className="text-[11px] text-indigo-300 uppercase font-semibold">
                        {language === "ar" ? "مدير النظام" : "Admin"}
                      </span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={12} className="text-sky-400 shrink-0" />
                      <span className="text-[11px] text-sky-400 uppercase font-semibold">
                        {language === "ar" && role.toLowerCase() === "staff" ? "موظف" : role}
                      </span>
                    </>
                  )}

                </div>

              </div>

            </div>

          </div>
        )}

        {/* MENUS */}

        <nav aria-label={language === "ar" ? "روابط التنقل" : "Navigation links"} className="flex-1 min-h-0 overflow-y-auto px-3 pb-3 pt-1 app-sidebar-nav">

          {groupedMenus.map((group) => (
            <div key={group.key} className="mb-3 last:mb-0">
              {!collapsed && (
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400/80 px-2.5 mb-1">
                  {language === "ar" ? group.labelAr : group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.rows.map((item) => (
                  <Item
                    key={item.key}
                    item={item}
                    active={page === item.key}
                    collapsed={collapsed}
                    language={language}
                    setPage={(p) => {
                      setPage(p);
                      onMobileOpenChange(false);
                    }}
                  />
                ))}
              </div>
            </div>
          ))}

        </nav>

        {/* FOOTER */}

        <div className="p-3 shrink-0 border-t border-white/10">

          <button
            type="button"
            onClick={handleLogout}
            disabled={busy}
            className="w-full h-9 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-300 flex items-center justify-center gap-2 text-xs font-semibold"
          >
            <LogOut size={15} />

            {!collapsed && (
              <span>
                {busy
                  ? "..."
                  : (language === "ar" ? "تسجيل الخروج" : "Logout")}
              </span>
            )}

          </button>

          {!collapsed && (
            <p className="text-center text-[10px] leading-4 text-slate-400/80 mt-2" dir="ltr">
              v{APP_VERSION} · © 2026 Abdelrhman Elmsawy
            </p>
          )}

        </div>

      </aside>
    </>
  );
}
