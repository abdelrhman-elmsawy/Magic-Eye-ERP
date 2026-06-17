import { useMemo } from "react";
import {
  Wallet,
  TrendingUp,
  CreditCard,
  AlertTriangle,
  Trophy,
  Receipt,
  ArrowUpRight
} from "lucide-react";

import { num } from "../utils/numbers";
import { money } from "../utils/money";
import { formatDate, todayDate } from "../utils/dates";

// Assuming StatCard is now a centralized component
import StatCard from "./ui/StatCard";

/* =====================================
   HELPERS
===================================== */

// Section component is removed as part of centralization or direct removal if not used widely
// function Section({ title, children }) { ... }

/* =====================================
   COMPONENT
===================================== */

export default function Dashboard({
  sales = [],
  products = [],
  purchases = [],
  customers = [],
  installments = []
}) {
  const now =
    useMemo(
      () => todayDate(),
      []
    );

  /* =====================================
     STATS
  ===================================== */

  const stats =
    useMemo(() => {
      const todaySales =
        sales.filter(
          (x) =>
            String(
              x.created_at ||
              ""
            )
              .slice(0, 10) === now.today
        );

      const monthSales =
        sales.filter(
          (x) =>
            String(
              x.created_at ||
              ""
            )
              .slice(0, 7) === now.month
        );

      const revenueToday =
        todaySales.reduce(
          (sum, x) =>
            sum +
            num(
              x.total ||
              0
            ),
          0
        );

      const revenueMonth =
        monthSales.reduce(
          (sum, x) =>
            sum +
            num(
              x.total ||
              0
            ),
          0
        );

      const profitToday =
        todaySales.reduce(
          (sum, x) =>
            sum +
            num(
              x.profit ||
              0
            ),
          0
        );

      const purchasesTotal =
        purchases.reduce(
          (sum, x) =>
            sum +
            num(
              x.total ||
              0
            ),
          0
        );

      const stockValue =
        products.reduce(
          (sum, x) =>
            sum +
            (
              num(
                x.price ||
                0
              ) *
              num(
                x.quantity ||
                0
              )
            ),
          0
        );

      const lowStock =
        products.filter(
          (x) =>
            num(
              x.quantity ||
              0
            ) <=
            num(
              x.min_quantity ||
              3
            )
        );

      const pending =
        installments.reduce(
          (sum, x) =>
            sum +
            num(
              x.remaining ||
              0
            ),
          0
        );

      return {
        revenueToday,
        revenueMonth,
        profitToday,
        purchasesTotal,
        stockValue,
        lowStock,
        pending
      };
    }, [
      sales,
      products,
      purchases,
      installments,
      now
    ]);

  /* =====================================
RECENT SALES
===================================== */

  const recentSales =
    useMemo(() => {
      return sales

        .slice()

        .sort(
          (a, b) =>
            new Date(
              b.created_at
            )

            -

            new Date(
              a.created_at
            )
        )

        .slice(
          0,
          6
        );
    }, [
      sales
    ]);

  /* =====================================
TOP PRODUCTS
===================================== */

  const topProducts =
    useMemo(() => {
      const map = {};

      sales.forEach(
        (x) => {

          const key =
            x.product_name ||
            "Unknown";

          map[key] =
            (map[key] || 0) +
            num(
              x.quantity ||
              0
            );
        }
      );

      return Object.entries(
        map
      )
        .sort(
          (a, b) =>
            b[1] -
            a[1]
        )
        .slice(
          0,
          5
        );
    }, [
      sales
    ]);

  /* =====================================
WEEK GRAPH
===================================== */

  const bars =
    useMemo(() => {
      const days =
        [0, 0, 0, 0, 0, 0, 0];

      sales.forEach(
        (sale) => {

          const d =
            new Date(
              sale.created_at
            );

          const day =
            d.getDay();

          days[day] +=

            num(
              sale.total ||
              0
            );
        }
      );

      const max =
        Math.max(
          ...days,
          1
        );

      return days.map(
        (x) =>
          (
            x /
            max
          ) *
          100
      );
    }, [
      sales
    ]);

  /* =====================================
RENDER
===================================== */

  return (

    <div className="space-y-6">

      <div>

        <h1 className="text-3xl font-bold">
          Dashboard
        </h1>

        <p className="text-slate-400 mt-1">
          Live business overview
        </p>

      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <StatCard // Replaced Card with StatCard for consistency
          title="Today Revenue"
          value={money(
            stats.revenueToday
          )}
          sub="Current day sales"
          icon={<Wallet size={20} />}
        />

        <StatCard // Replaced Card with StatCard for consistency
          title="Today Profit"
          value={money(
            stats.profitToday
          )}
          sub="Net earnings"
          icon={<TrendingUp size={20} />}
        />

        <StatCard // Replaced Card with StatCard for consistency
          title="Monthly Revenue"
          value={money(
            stats.revenueMonth
          )}
          sub="Current month"
          icon={<Receipt size={20} />}
        />

        <StatCard // Replaced Card with StatCard for consistency
          title="Pending Installments"
          value={money(
            stats.pending
          )}
          sub="Remaining balance"
          icon={<CreditCard size={20} />}
        />

      </div>

      {/* REMAINDER OF JSX */}

      {/* Example of using Section (if created) */}
      {/* <Section title="Recent Activity">
        <div>...</div>
      </Section> */}

    </div>

  );
}
