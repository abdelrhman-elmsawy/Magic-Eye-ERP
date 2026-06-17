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

/* =====================================
   CONFIG
===================================== */

const STORAGE_KEY =
  "magic-eye-closed-alerts";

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

function Stat({
  title,
  value,
  icon
}) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-400">
            {title}
          </p>

          <h3 className="text-2xl font-bold mt-2">
            {value}
          </h3>
        </div>

        <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 flex items-center justify-center">
          {icon}
        </div>
      </div>
    </div>
  );
}

/* =====================================
   COMPONENT
===================================== */

export default function AlertsPanel({
  products = [],
  installments = []
}) {
  const [type, setType] =
    useState("all");

  const [search, setSearch] =
    useState("");

  const [closed, setClosed] =
    useState(() => []);

  /* =====================================
     LOCAL STORAGE
  ===================================== */

  useEffect(() => {
    try {
      const saved =
        localStorage.getItem(
          STORAGE_KEY
        );

      if (saved) {
        setClosed(
          JSON.parse(
            saved
          )
        );
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(
          closed
        )
      );
    } catch {}
  }, [closed]);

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
                "out"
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
                "low"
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
                remain >
                5000
                  ? "high"
                  : "medium",

              title:
                "Pending Installment",

              text:
                x.customer_name,

              value:
                remain.toLocaleString() +
                " EGP",

              icon:
                "money"
            });
          }
        }
      );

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
      installments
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
    setClosed(
      (prev) =>
        prev.includes(id)
          ? prev
          : [
              ...prev,
              id
            ]
    );
  }

  function resetClosed() {
    setClosed([]);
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
            onClick={
              resetClosed
            }
            className="h-11 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold"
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

                  <button
                    onClick={() =>
                      dismiss(
                        a.id
                      )
                    }
                    className="h-10 px-4 rounded-2xl bg-white/10 hover:bg-white/15 flex items-center gap-2"
                  >
                    <X
                      size={16}
                    />
                    Dismiss
                  </button>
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
