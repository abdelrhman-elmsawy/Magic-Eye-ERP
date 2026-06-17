import { useMemo } from "react";
import {
  BarChart3,
  TrendingUp,
  AlertTriangle,
  Boxes
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend
} from "recharts";

import { num } from "../utils/numbers";
import { money } from "../utils/money"; // Renamed egp to money for consistency

/* =====================================
   HELPERS
===================================== */

const COLORS = {
  green: "#16a34a",
  blue: "#2563eb",
  purple: "#7c3aed",
  red: "#dc2626"
};

// num is imported
// egp is replaced by money

function monthKey(date) {
  const d =
    new Date(
      date ||
        Date.now()
    );

  return `${d.getFullYear()}-${String(
    d.getMonth() + 1
  ).padStart(2, "0")}`;
}

function monthLabel(key) {
  const [y, m] =
    key.split("-");

  return new Date(
    Number(y),
    Number(m) - 1
  ).toLocaleString(
    "en",
    {
      month: "short"
    }
  );
}

// StatCard should be a common UI component.
// Replicating the StatCard from previous successful commit for consistency.
function StatCard({
  title,
  value,
  icon,
  color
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

        <div
          className="w-12 h-12 rounded-2xl grid place-items-center"
          style={{
            background: color
          }}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

/* =====================================
   COMPONENT
===================================== */

export default function DashboardCharts({
  sales = [],
  purchases = [],
  products = []
}) {
  /* =====================================
     MONTHLY SALES
  ===================================== */

  const monthlySales =
    useMemo(() => {
      const map = {};

      sales.forEach(
        (x) => {
          const key =
            monthKey(
              x.created_at
            );

          map[key] =
            (map[key] || 0) +
            num(
              x.total
            );
        }
      );

      return Object.keys(
        map
      )
        .sort()
        .map(
          (k) => ({
            name:
              monthLabel(
                k
              ),
            total:
              map[k]
          })
        );
    }, [sales]);

  /* =====================================
     MONTHLY PROFIT
  ===================================== */

  const monthlyProfit =
    useMemo(() => {
      const map = {};

      sales.forEach(
        (x) => {
          const key =
            monthKey(
              x.created_at
            );

          map[key] =
            (map[key] || 0) +
            num(
              x.profit
            );
        }
      );

      return Object.keys(
        map
      )
        .sort()
        .map(
          (k) => ({
            name:
              monthLabel(
                k
              ),
            profit:
              map[k]
          })
        );
    }, [sales]);

  /* =====================================
     TOP PRODUCTS
  ===================================== */

  const topProducts =
    useMemo(() => {
      const map = {};

      sales.forEach(
        (x) => {
          const name =
            x.product_name ||
            "Unknown";

          map[name] =
            (map[name] || 0) +
            num(
              x.quantity
            );
        }
      );

      return Object.keys(
        map
      )
        .map(
          (k) => ({
            name: k,
            qty:
              map[k]
          })
        )
        .sort(
          (
            a,
            b
          ) =>
            b.qty -
            a.qty
        )
        .slice(
          0,
          5
        );
    }, [sales]);

  /* =====================================
     STOCK
  ===================================== */

  const stockData =
    useMemo(() => {
      const low =
        products.filter(
          (p) =>
            num(
              p.quantity
            ) <=
            num(
              p.min_quantity ||
                3
            )
        ).length;

      return [
        {
          name:
            "Normal",
          value:
            Math.max(
              0,
              products.length -
                low
            )
        },
        {
          name:
            "Low",
          value:
            low
        }
      ];
    }, [products]);

  /* =====================================
     TOTALS
  ===================================== */

  const totalRevenue =
    sales.reduce(
      (
        s,
        x
      ) =>
        s +
        num(
          x.total
        ),
      0
    );

  const totalProfit =
    sales.reduce(
      (
        s,
        x
      ) =>
        s +
        num(
          x.profit
        ),
      0
    );

  const totalStock =
    products.reduce(
      (
        s,
        x
      ) =>
        s +
        num(
          x.quantity
        ),
      0
    );

  const lowStock =
    stockData[1]
      ?.value || 0;

  /* =====================================
     RENDER
  ===================================== */

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <StatCard // Using centralized StatCard
          title="Revenue"
          value={money(
            totalRevenue
          )}
          color={
            COLORS.green
          }
          icon={
            <TrendingUp
              size={20}
              color="#fff"
            />
          }
        />

        <StatCard // Using centralized StatCard
          title="Profit"
          value={money(
            totalProfit
          )}
          color={
            COLORS.blue
          }
          icon={
            <BarChart3
              size={20}
              color="#fff"
            />
          }
        />

        <StatCard // Using centralized StatCard
          title="Stock Units"
          value={
            totalStock
          }
          color={
            COLORS.purple
          }
          icon={
            <Boxes
              size={20}
              color="#fff"
            />
          }
        />

        <StatCard // Using centralized StatCard
          title="Low Stock"
          value={
            lowStock
          }
          color={
            COLORS.red
          }
          icon={
            <AlertTriangle
              size={20}
              color="#fff"
            />
          }
        />

      </div>
    </div>
  );
}
