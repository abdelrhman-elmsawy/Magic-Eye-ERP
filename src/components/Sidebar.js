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
  CheckCircle2,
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
  return (
    <button
      onClick={() =>
        setPage(item.key)
      }
      title={
        collapsed
          ? item.label
          : ""
      }
      aria-current={active ? "page" : undefined}
      className={`app-sidebar-item ${active ? "is-active" : ""}`}
    >
      {item.icon}

      {!collapsed && (
        <>
          <span className="flex-1 text-left truncate font-medium">
            {language === "ar" ? ({Dashboard:"لوحة التحكم",Products:"المنتجات",Branches:"الفروع",Sell:"بيع",Sales:"المبيعات",Purchases:"المشتريات",Customers:"العملاء",Suppliers:"الموردون",Installments:"الأقساط",Users:"المستخدمون",Alerts:"التنبيهات",Reports:"التقارير",Accounting:"المحاسبة",Documents:"المستندات",Warehouses:"المخازن","Finance Ops":"الأصول والشيكات",Manufacturing:"التصنيع",Settings:"الإعدادات",Preferences:"تفضيلاتي"}[item.label] || item.label) : item.label}
          </span>

          {active && (
            <CheckCircle2 size={15} />
          )}
        </>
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
    if (
      !canAccess(
        role,
        page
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
            x.key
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
    app-sidebar-panel fixed lg:static z-50 top-0 h-screen
    flex flex-col transition-all duration-300
    ${collapsed ? "w-[92px]" : "w-[290px]"}
    ${
      mobileOpen
        ? "translate-x-0 visible"
        : "-translate-x-full invisible lg:translate-x-0 lg:visible"
    }
  `;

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

        <div className="p-4 border-b border-white/10">

          <div className={`flex items-center ${
            collapsed
              ? "justify-center"
              : "justify-between"
          }`}>

            {!collapsed && (
              <div className="flex items-center gap-3 min-w-0">

                {logo ? (
                  <img
                    src={logoOrDefault(logo)}
                    alt="logo"
                    className="w-11 h-11 rounded-2xl object-cover"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 grid place-items-center font-bold">
                    M
                  </div>
                )}

                <div className="truncate">
                  <h2 className="font-bold truncate">
                    {company}
                  </h2>

                  <p className="text-xs text-slate-400">
                    {language === "ar" ? "نظام تخطيط موارد المؤسسة" : "ERP System"}
                  </p>
                </div>

              </div>
            )}

            <div className="flex gap-2">

              <button
                onClick={() =>
                  setCollapsed(
                    !collapsed
                  )
                }
                className="w-10 h-10 rounded-xl bg-white/5"
              >
                {collapsed ? (
                  <ChevronRight size={16} />
                ) : (
                  <ChevronLeft size={16} />
                )}
              </button>

              <button
                type="button"
                onClick={() => onClose?.()}
                aria-label={language === "ar" ? "إغلاق القائمة" : "Close navigation"}
                className="lg:hidden w-10 h-10 rounded-xl bg-white/5"
              >
                <X size={16} />
              </button>

            </div>

          </div>

        </div>

        {/* USER */}

        {!collapsed && (
          <div className="p-4">

            <div className="rounded-3xl bg-white/5 border border-white/10 p-4 flex gap-3">

              <div className="w-11 h-11 rounded-2xl bg-indigo-600 grid place-items-center font-bold">
                {initials}
              </div>

              <div className="min-w-0">

                <p className="font-semibold truncate">
                  {user?.username}
                </p>

                <div className="flex items-center gap-2 mt-1">

                  {isOwner ? (
                    <>
                      <Crown size={13} className="text-amber-400" />
                      <span className="text-xs text-amber-400 uppercase">
                        {language === "ar" ? "المالك" : "Owner"}
                      </span>
                    </>
                  ) : isAdmin ? (
                    <>
                      <Shield size={13} className="text-indigo-300" />
                      <span className="text-xs text-indigo-300 uppercase">
                        {language === "ar" ? "مدير النظام" : "Admin"}
                      </span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={13} className="text-sky-400" />
                      <span className="text-xs text-sky-400 uppercase">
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

        <nav aria-label={language === "ar" ? "روابط التنقل" : "Navigation links"} className="flex-1 overflow-y-auto px-4 pb-4">

          {!collapsed && (
            <p className="text-xs uppercase tracking-widest text-slate-500 px-2 mb-3">
              {language === "ar" ? "التنقل" : "Navigation"}
            </p>
          )}

          {menus.map(
            (item) => (
              <Item
                key={item.key}
                item={item}
                active={
                  page === item.key
                }
                collapsed={collapsed}
                language={language}
                setPage={(p) => {
                  setPage(p);
                  onMobileOpenChange(false);
                }}
              />
            )
          )}

        </nav>

        {/* FOOTER */}

        <div className="p-4 border-t border-white/10">

          <button
            onClick={handleLogout}
            disabled={busy}
            className="w-full h-12 rounded-2xl bg-red-500/10 text-red-400 flex items-center justify-center gap-3"
          >
            <LogOut size={18} />

            {!collapsed && (
              <span>
                {busy
                  ? "..."
                  : "Logout"}
              </span>
            )}

          </button>

          {!collapsed && (
            <>
              <div className="mt-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={13} />
                {language === "ar" ? "النظام متصل" : "System Online"}
              </div>

              <p className="text-center text-xs text-slate-500 mt-3">
                {language === "ar" ? "الإصدار" : "Version"} {APP_VERSION} {language === "ar" ? "المميز" : "Premium"}
              </p>
              <p className="text-center text-[10px] leading-4 text-slate-500 mt-2" dir="ltr">
                © 2026 Abdelrhman Elmsawy
              </p>
              <p className="text-center text-[10px] leading-4 text-slate-500" dir={language === "ar" ? "rtl" : "ltr"}>
                {language === "ar" ? "جميع الحقوق محفوظة" : "All rights reserved"}
              </p>
            </>
          )}

        </div>

      </aside>
    </>
  );
}
