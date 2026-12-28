import {
  Routes,
  Route,
  Navigate,
  useLocation
} from "react-router-dom";

import {
  lazy,
  Suspense,
  memo
} from "react";

import {
  canAccess
} from "../utils/permissions";

/* =====================================
   LOADER
===================================== */

const Loader =
  memo(function Loader() {
    return (
      <div className="grid gap-4">
        <div className="h-28 rounded-3xl bg-white/5 animate-pulse" />
        <div className="h-28 rounded-3xl bg-white/5 animate-pulse" />
        <div className="h-28 rounded-3xl bg-white/5 animate-pulse" />
      </div>
    );
  });

/* =====================================
   LAZY PAGES
===================================== */

const Dashboard =
  lazy(() =>
    import(
      "../components/Dashboard"
    )
  );

const Reports =
  lazy(() =>
    import(
      "../components/Reports"
    )
  );

const Products =
  lazy(() =>
    import(
      "../components/Products"
    )
  );

const Sales =
  lazy(() =>
    import(
      "../components/Sales"
    )
  );

const Purchases =
  lazy(() =>
    import(
      "../components/Purchases"
    )
  );

const Customers =
  lazy(() =>
    import(
      "../components/Customers"
    )
  );

const Suppliers =
  lazy(() =>
    import(
      "../components/Suppliers"
    )
  );

const Users =
  lazy(() =>
    import(
      "../components/Users"
    )
  );

const Installments =
  lazy(() =>
    import(
      "../components/Installments"
    )
  );

const AlertsPanel =
  lazy(() =>
    import(
      "../components/AlertsPanel"
    )
  );

const SettingsPage =
  lazy(() =>
    import(
      "../components/SettingsPage"
    )
  );

const PersonalPreferencesPage =
  lazy(() =>
    import(
      "../components/PersonalPreferencesPage"
    )
  );

const BranchManagement =
  lazy(() =>
    import(
      "../components/BranchManagement"
    )
  );

const AccountingWorkspace =
  lazy(() =>
    import(
      "../components/AccountingWorkspace"
    )
  );

const CommercialDocuments =
  lazy(() =>
    import(
      "../components/CommercialDocuments"
    )
  );

const WarehouseManagement =
  lazy(() =>
    import(
      "../components/WarehouseManagement"
    )
  );

const FinanceOps =
  lazy(() =>
    import(
      "../components/FinanceOps"
    )
  );

const ManufacturingWorkspace =
  lazy(() =>
    import(
      "../components/ManufacturingWorkspace"
    )
  );

const BillingPage = lazy(() => import("../components/BillingPage"));
const PlatformAdminPage = lazy(() => import("../components/PlatformAdminPage"));

/* =====================================
   ROUTE CONFIG
===================================== */

const ROUTES = [
  {
    path:
      "/dashboard",

    page:
      "dashboard",

    component:
      Dashboard,

    props: (
      stats,
      actions,
      user
    ) => ({
      user,

      products:
        stats.products,

      sales:
        stats.sales,

      purchases:
        stats.purchases
    })
  },

  {
    path:
      "/reports",

    page:
      "reports",

    component:
      Reports,

    props: (
      stats,
      actions,
      user
    ) => ({
      user,

      sales:
        stats.sales,

      purchases:
        stats.purchases,

      customers:
        stats.customers,

      installments:
        stats.installments,

      products:
        stats.products
    })
  },

  {
    path:
      "/products",

    page:
      "products",

    component:
      Products,

    props: (
      stats,
      actions,
      user,
      setInvoice
    ) => ({
      user,

      products:
        stats.products,

      customers:
        stats.customers,

      addProduct:
        actions.addProduct,

      updateProduct:
        actions.updateProduct,

      deleteProduct:
        actions.deleteProduct,

      sellProduct:
        actions.sellProduct,

      addStock:
        actions.addStock,

      setInvoice
    })
  },

  {
    path:
      "/sales",

    page:
      "sales",

    component:
      Sales,

    props: (
      stats,
      actions,
      user,
      setInvoice
    ) => ({
      user,

      sales:
        stats.sales,

      products:
        stats.products,

      onDelete:
        actions.deleteSale,

      onPrint:
        setInvoice
    })
  },

  {
    path:
      "/purchases",

    page:
      "purchases",

    component:
      Purchases,

    props: (
      stats,
      actions,
      user
    ) => ({
      user,

      purchases:
        stats.purchases,

      suppliers:
        stats.suppliers,

      products:
        stats.products,

      addPurchase:
        actions.addPurchase,

      deletePurchase:
        actions.deletePurchase
    })
  },

  {
    path:
      "/customers",

    page:
      "customers",

    component:
      Customers,

    props: (
      stats,
      actions,
      user
    ) => ({
      user,

      customers:
        stats.customers,

      sales:
        stats.sales,

      addCustomer:
        actions.addCustomer,

      updateCustomer:
        actions.updateCustomer,

      deleteCustomer:
        actions.deleteCustomer,

      linkCustomerHistory:
        actions.linkCustomerHistory
    })
  },

  {
    path:
      "/suppliers",

    page:
      "suppliers",

    component:
      Suppliers,

    props: (
      stats,
      actions,
      user
    ) => ({
      user,

      suppliers:
        stats.suppliers,

      purchases:
        stats.purchases,

      addSupplier:
        actions.addSupplier,

      updateSupplier:
        actions.updateSupplier,

      deleteSupplier:
        actions.deleteSupplier
    })
  },

  {
    path:
      "/users",

    page:
      "users",

    component:
      Users,

    props: (
      stats,
      actions,
      user
    ) => ({
      user,

      users:
        stats.users,

      addUser:
        actions.addUser,

      updateUser:
        actions.updateUser,

      deleteUser:
        actions.deleteUser,

      resetPassword:
        actions.resetPassword,

      toggleUserStatus:
        actions.toggleUserStatus
    })
  },

  {
    path:
      "/installments",

    page:
      "installments",

    component:
      Installments,

    props: (
      stats,
      actions,
      user
    ) => ({
      user,

      installments:
        stats.installments,

      customers:
        stats.customers,

      addInstallment:
        actions.addInstallment,

      payInstallment:
        actions.payInstallment,

      deleteInstallment:
        actions.deleteInstallment
    })
  },

  {
    path:
      "/alerts",

    page:
      "alerts",

    component:
      AlertsPanel,

    props: (
      stats,
      actions,
      user,
      setInvoice,
      theme,
      setTheme,
      language
    ) => ({
      products:
        stats.products,

      installments:
        stats.installments,

      user,
      language
    })
  },

  {
    path:
      "/branches",

    page:
      "branches",

    component:
      BranchManagement,

    props: (
      stats,
      actions,
      user,
      setInvoice,
      theme,
      setTheme,
      language
    ) => ({
      language
    })
  },

  {
    path:
      "/preferences",

    page:
      "preferences",

    component:
      PersonalPreferencesPage,

    props: (
      stats,
      actions,
      user,
      setInvoice,
      theme,
      setTheme,
      language,
      setLanguage
    ) => ({
      user,
      theme,
      setTheme,
      language,
      setLanguage
    })
  },

  {
    path:
      "/settings",

    page:
      "settings",

    component:
      SettingsPage,

    props: (
      stats,
      actions,
      user,
      setInvoice,
      theme,
      setTheme,
      language
    ) => ({
      user,
      language
    })
  },

  {
    path: "/accounting",
    page: "accounting",
    component: AccountingWorkspace,
    props: (stats, actions, user, setInvoice, theme, setTheme, language) => ({
      user,
      language
    })
  },

  {
    path: "/documents",
    page: "documents",
    component: CommercialDocuments,
    props: (stats, actions, user, setInvoice, theme, setTheme, language) => ({
      products: stats.products,
      language
    })
  },

  {
    path: "/warehouses",
    page: "warehouses",
    component: WarehouseManagement,
    props: (stats, actions, user, setInvoice, theme, setTheme, language) => ({
      user,
      products: stats.products,
      language
    })
  },

  {
    path: "/finance-ops",
    page: "finance-ops",
    component: FinanceOps,
    props: (stats, actions, user, setInvoice, theme, setTheme, language) => ({
      customers: stats.customers,
      suppliers: stats.suppliers,
      language
    })
  },

  {
    path: "/manufacturing",
    page: "manufacturing",
    component: ManufacturingWorkspace,
    props: (stats, actions, user, setInvoice, theme, setTheme, language) => ({
      products: stats.products,
      language
    })
  },

  {
    path: "/billing",
    page: "settings",
    component: BillingPage,
    props: (stats, actions, user, setInvoice, theme, setTheme, language) => ({
      user,
      language
    })
  },

  {
    path: "/platform-admin",
    page: "settings",
    component: PlatformAdminPage,
    props: (stats, actions, user, setInvoice, theme, setTheme, language) => ({
      user,
      language
    })
  }
];

/* =====================================
   HELPERS
===================================== */

function getFirstAllowedPage(
  role
) {
  const found =
    ROUTES.find(
      (r) =>
        canAccess(
          role,
          r.page
        )
    );

  return found
    ? found.page
    : "login";
}

/* =====================================
   GUARD
===================================== */

function Protect({
  user,
  page,
  children
}) {
  if (
    canAccess(
      user?.role,
      page
    )
  ) {
    return children;
  }

  return (
    <Navigate
      to={`/${getFirstAllowedPage(
        user?.role
      )}`}
      replace
    />
  );
}

/* =====================================
   APP ROUTES
===================================== */

export default function AppRoutes({
  branchId = null,
  user,
  stats,
  actions,
  setInvoice,
  theme,
  setTheme,
  language,
  setLanguage
}) {
  const location = useLocation();
  const initialSearch = typeof location.state?.globalSearchQuery === "string"
    ? location.state.globalSearchQuery
    : "";

  const home =
    getFirstAllowedPage(
      user?.role
    );

  return (
    <Routes>

      {ROUTES.map(
        (
          route
        ) => {
          const Component =
            route.component;

          return (
            <Route
              key={
                route.path
              }
              path={
                route.path
              }
              element={
                <Protect
                  user={
                    user
                  }
                  page={
                    route.page
                  }
                >
                  <Suspense
                    fallback={
                      <Loader />
                    }
                  >
                    <Component
                      {...route.props(
                        stats,
                        actions,
                        user,
                        setInvoice,
                        theme,
                        setTheme,
                        language,
                        setLanguage
                      )}
                      initialSearch={initialSearch}
                      branchId={branchId}
                    />
                  </Suspense>
                </Protect>
              }
            />
          );
        }
      )}

      {/* DEFAULT */}

      <Route
        path="*"
        element={
          <Navigate
            to={`/${home}`}
            replace
          />
        }
      />

    </Routes>
  );
}
