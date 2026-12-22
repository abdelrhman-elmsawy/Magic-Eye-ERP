import {
  useMemo,
  useState,
  useEffect
} from "react";

import {
  AlertTriangle,
  PackageX,
  CreditCard,
  BellRing,
  CheckCircle2,
  Search,
  X,
  Clock3,
  ShieldAlert,
  BadgeAlert
} from "lucide-react";

import StatCard from "./ui/StatCard";
import { useNavigate } from "react-router-dom";
import { canAccess, canAccessResource, canViewFinancialDetails } from "../utils/permissions";
import api from "../api";
import { resolveAlertDestination, alertDismissalStorageKey } from "../../shared/alertNavigation.mjs";

/* =====================================
   CONFIG
===================================== */

/* =====================================
   HELPERS
===================================== */

function iconOf(name) {
  if (name === "out") {
    return (
      <PackageX
        size={18}
      />
    );
  }

  if (name === "low") {
    return (
      <AlertTriangle
        size={18}
      />
    );
  }

  return (
    <CreditCard
      size={18}
    />
  );
}

function colorOf(level) {
  if (level === "high") {
    return {
      border:
        "border-red-500/30",
      bg:
        "bg-red-500/10",
      text:
        "text-red-300"
    };
  }

  if (level === "medium") {
    return {
      border:
        "border-amber-500/30",
      bg:
        "bg-amber-500/10",
      text:
        "text-amber-300"
    };
  }

  return {
    border:
      "border-emerald-500/30",
    bg:
      "bg-emerald-500/10",
    text:
      "text-emerald-300"
  };
}


/* =====================================
   STORAGE
===================================== */

function readClosedAlerts(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/* =====================================
   COMPONENT
===================================== */

export default function AlertsPanel({
  products = [],
  installments = [],
  user,
  branchId = null,
  language = "en"
}) {
  const navigate = useNavigate();
  const storageKey = alertDismissalStorageKey(user?.id, branchId);
  const [type, setType] =
    useState("all");

  const [search, setSearch] =
    useState("");

  const [inventoryHealth, setInventoryHealth] = useState(null);
  const [inventoryHealthError, setInventoryHealthError] = useState(false);
  const [inventoryHealthLoading, setInventoryHealthLoading] = useState(false);

  useEffect(() => {
    if (!canAccessResource(user?.role, "dashboard") || !canAccessResource(user?.role, "products")) {
      setInventoryHealth(null);
      setInventoryHealthError(false);
      setInventoryHealthLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setInventoryHealth(null);
    setInventoryHealthError(false);
    setInventoryHealthLoading(true);

    api.get("/reports/inventory-health", { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        const payload = response?.data?.data;
        if (response?.data?.success && payload && typeof payload === "object") {
          setInventoryHealth(payload);
        } else {
          setInventoryHealthError(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setInventoryHealthError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setInventoryHealthLoading(false);
      });

    return () => controller.abort();
  }, [user?.id, user?.role, branchId]);

  const localToday = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  })();
  const inventoryHealthFresh = inventoryHealth?.asOfDate === localToday;

  const [closedState, setClosedState] = useState(() => ({
    key: storageKey,
    ids: readClosedAlerts(storageKey)
  }));
  const closed = closedState.key === storageKey ? closedState.ids : [];

  /* =====================================
     LOCAL STORAGE
  ===================================== */

  useEffect(() => {
    if (closedState.key === storageKey) return;
    setClosedState({
      key: storageKey,
      ids: readClosedAlerts(storageKey)
    });
  }, [storageKey, closedState.key]);

  useEffect(() => {
    if (closedState.key !== storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(closedState.ids));
    } catch {}
  }, [closedState, storageKey]);

  /* =====================================
     OPTIMIZED LOOKUP
  ===================================== */

  const closedSet =
    useMemo(
      () =>
        new Set(
          closed
        ),
      [closed]
    );

  /* =====================================
     BUILD ALERTS
  ===================================== */

  const alerts =
    useMemo(() => {
      const rows = [];

      products.forEach(
        (p) => {
          const qty =
            Number(
              p.quantity ||
                0
            );

          const min =
            Number(
              p.min_quantity ||
                3
            );

          if (
            qty === 0
          ) {
            rows.push({
              id:
                "out-" +
                p.id,

              type:
                "stock",

              level:
                "high",

              title:
                "Out Of Stock",

              text:
                p.name,

              value:
                "Qty: 0",

              icon:
                "out",

              searchQuery:
                p.name
            });
          } else if (
            qty <= min
          ) {
            rows.push({
              id:
                "low-" +
                p.id,

              type:
                "stock",

              level:
                "medium",

              title:
                "Low Stock",

              text:
                p.name,

              value:
                "Qty: " +
                qty,

              icon:
                "low",

              searchQuery:
                p.name
            });
          }
        }
      );

      installments.forEach(
        (x) => {
          const remain =
            Number(
              x.remaining ||
                0
            );

          if (
            remain > 0
          ) {
            rows.push({
              id:
                "ins-" +
                x.id,

              type:
                "finance",

              level:
                canViewFinancialDetails(user?.role) && remain > 5000
                  ? "high"
                  : "medium",

              title:
                "Pending Installment",

              text:
                x.customer_name,

              value:
                canViewFinancialDetails(user?.role)
                  ? remain.toLocaleString() + " EGP"
                  : (language === "ar" ? "رصيد قائم" : "Open balance"),

              icon:
                "money",

              searchQuery:
                x.customer_name
            });
          }
        }
      );


      // Movement signals are actionable only while their source snapshot is current.
      if (inventoryHealthFresh && Array.isArray(inventoryHealth?.items)) {
        inventoryHealth.items.forEach((item) => {
          if (item.status !== "overstock" && item.status !== "slow_moving") return;
          const isOverstock = item.status === "overstock";
          const evidence = isOverstock
            ? Number(item.stockCoverageDays)
            : Number(item.daysSinceLastSale);
          const evidenceKey = Number.isFinite(evidence) ? String(evidence) : "unknown";
          rows.push({
            id: `inventory-${item.id}-${item.status}-${evidenceKey}`,
            type: "stock",
            level: isOverstock ? "medium" : "low",
            title: isOverstock
              ? (language === "ar" ? "مخزون زائد" : "Overstock")
              : (language === "ar" ? "منتج بطيء الحركة" : "Slow-moving product"),
            text: item.name,
            value: isOverstock
              ? (language === "ar" ? `تغطية مخزون ${evidence} يومًا` : `${evidence} days of stock cover`)
              : (language === "ar" ? `آخر بيع منذ ${evidence} يومًا` : `Last sale ${evidence} days ago`),
            icon: "low",
            searchQuery: item.name
          });
        });
      }

      rows.sort(
        (
          a,
          b
        ) => {
          const order =
            {
              high: 0,
              medium: 1,
              low: 2
            };

          return (
            order[
              a.level
            ] -
            order[
              b.level
            ]
          );
        }
      );

      return rows;
    }, [
      products,
      installments,
      inventoryHealth,
      inventoryHealthFresh,
      language,
      user?.role
    ]);

  /* =====================================
     FILTERED
  ===================================== */

  const filtered =
    useMemo(() => {
      const keyword =
        search
          .trim()
          .toLowerCase();

      return alerts.filter(
        (a) => {
          if (
            closedSet.has(
              a.id
            )
          ) {
            return false;
          }

          if (
            type !==
              "all" &&
            a.type !==
              type
          ) {
            return false;
          }

          if (
            keyword &&
            !(
              a.title +
              " " +
              a.text
            )
              .toLowerCase()
              .includes(
                keyword
              )
          ) {
            return false;
          }

          return true;
        }
      );
    }, [
      alerts,
      type,
      search,
      closedSet
    ]);

  /* =====================================
     STATS
  ===================================== */

  const total =
    filtered.length;

  const high =
    filtered.filter(
      (x) =>
        x.level ===
        "high"
    ).length;

  const medium =
    filtered.filter(
      (x) =>
        x.level ===
        "medium"
    ).length;

  const safe =
    total === 0;

  /* =====================================
     ACTIONS
  ===================================== */

  function dismiss(id) {
    setClosedState((previous) => {
      const current = previous.key === storageKey ? previous.ids : [];
      if (current.includes(id)) return previous;
      return { key: storageKey, ids: [...current, id] };
    });
  }

  function resetClosed() {
    setClosedState({ key: storageKey, ids: [] });
  }

  function openRelatedRecord(alert) {
    const destination = resolveAlertDestination(alert);
    if (!destination || !canAccess(user?.role, destination.route)) return;

    navigate(`/${destination.route}`, {
      state: { globalSearchQuery: destination.searchQuery }
    });
  }

  /* =====================================
     RENDER
  ===================================== */

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">
            Alerts Center
          </h1>

          <p className="text-slate-400 mt-1">
            Smart warnings & business monitoring
          </p>
        </div>

        <div className="text-sm px-4 py-2 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-2">
          <Clock3
            size={14}
          />
          Live Monitoring
        </div>
      </div>


      {(inventoryHealthError || (inventoryHealth && !inventoryHealthFresh)) && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200" role="status">
          {language === "ar"
            ? (inventoryHealthError ? "تعذر تحديث إشارات حركة المخزون؛ لا يتم اعتماد تنبيهات من مصدر فاشل." : "بيانات حركة المخزون ليست محدثة لليوم؛ تم إيقاف تنبيهاتها حتى تحديث المصدر.")
            : (inventoryHealthError ? "Inventory movement signals could not be refreshed; failed-source alerts are withheld." : "Inventory movement data is not current for today. Its alerts are withheld until the source refreshes.")}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard // Using centralized StatCard
          title="All Alerts"
          value={total}
          icon={
            <BellRing
              size={20}
            />
          }
        />

        <StatCard // Using centralized StatCard
          title="Critical"
          value={high}
          icon={
            <ShieldAlert
              size={20}
            />
          }
        />

        <StatCard // Using centralized StatCard
          title="Medium"
          value={medium}
          icon={
            <BadgeAlert
              size={20}
            />
          }
        />

        <StatCard // Using centralized StatCard
          title="Resolved"
          value={
            closed.length
          }
          icon={
            <CheckCircle2
              size={20}
            />
          }
        />
      </div>

      <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
        <div className="grid md:grid-cols-3 gap-3">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-3.5 text-slate-400"
            />

            <input
              value={
                search
              }
              onChange={(e) =>
                setSearch(
                  e.target
                    .value
                )
              }
              placeholder="Search alerts..."
              className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 pl-10 pr-4 outline-none"
            />
          </div>

          <select
            value={type}
            onChange={(e) =>
              setType(
                e.target
                  .value
              )
            }
            className="h-11 rounded-2xl bg-slate-900 border border-white/10 px-4 outline-none"
          >
            <option value="all">
              All Types
            </option>

            <option value="stock">
              Stock
            </option>

            <option value="finance">
              Finance
            </option>
          </select>

          <button
            type="button"
            onClick={resetClosed}
            className="h-11 px-5 w-auto shrink-0 whitespace-nowrap rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
          >
            Reset Closed Alerts
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {filtered.map(
          (a) => {
            const c =
              colorOf(
                a.level
              );
            const destination = resolveAlertDestination(a);
            const canOpen = Boolean(
              destination && canAccess(user?.role, destination.route)
            );

            return (
              <div
                key={
                  a.id
                }
                className={`rounded-3xl border ${c.border} ${c.bg} p-4`}
              >
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-black/20 flex items-center justify-center">
                      {iconOf(
                        a.icon
                      )}
                    </div>

                    <div>
                      <h3 className="font-semibold">
                        {
                          a.title
                        }
                      </h3>

                      <p className="text-sm text-slate-300 mt-1">
                        {
                          a.text
                        }
                      </p>

                      <p className={`text-sm mt-1 ${c.text}`}>
                        {
                          a.value
                        }
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    {canOpen && (
                      <button
                        type="button"
                        onClick={() => openRelatedRecord(a)}
                        className="h-10 px-4 rounded-2xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/20 text-sm font-medium"
                      >
                        {language === "ar" ? "فتح السجل" : "Open record"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => dismiss(a.id)}
                      className="h-10 px-4 rounded-2xl bg-white/10 hover:bg-white/15 flex items-center gap-2"
                    >
                      <X size={16} />
                      {language === "ar" ? "إخفاء" : "Dismiss"}
                    </button>
                  </div>
                </div>
              </div>
            );
          }
        )}

        {safe && (
          <div className="rounded-3xl border border-emerald-500/20 bg-emerald-500/10 p-6">
            <div className="flex items-center gap-3">
              <CheckCircle2
                size={22}
              />

              <div>
                <h3 className="font-semibold">
                  No Alerts Right Now
                </h3>

                <p className="text-sm text-slate-300 mt-1">
                  Operations are running normally.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
