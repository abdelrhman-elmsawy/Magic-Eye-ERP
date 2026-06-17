import {
  useMemo
} from "react";

import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend
} from "recharts";

import {
  Wallet,
  TrendingUp,
  AlertTriangle
} from "lucide-react";

/* =====================================
   HELPERS
===================================== */

function num(v) {
  return Number(v) || 0;
}

function money(v) {
  return `${num(v).toLocaleString()} EGP`;
}

/* =====================================
   COMPONENT
===================================== */

export default function ProfitPieChart({
  sales = [],
  purchases = []
}) {
  const {
    revenue,
    cost,
    profit,
    chartData,
    isLoss
  } = useMemo(() => {
    const revenue =
      sales.reduce(
        (sum, x) =>
          sum +
          num(x.total),
        0
      );

    const cost =
      purchases.reduce(
        (sum, x) =>
          sum +
          num(x.total),
        0
      );

    const profit =
      revenue - cost;

    const isLoss =
      profit < 0;

    const chartData =
      isLoss
        ? [
            {
              name:
                "Purchases",
              value: cost
            },
            {
              name:
                "Loss",
              value:
                Math.abs(
                  profit
                )
            }
          ]
        : [
            {
              name:
                "Purchases",
              value: cost
            },
            {
              name:
                "Profit",
              value:
                profit
            }
          ];

    return {
      revenue,
      cost,
      profit,
      chartData,
      isLoss
    };
  }, [
    sales,
    purchases
  ]);

  const COLORS =
    isLoss
      ? [
          "#ef4444",
          "#f59e0b"
        ]
      : [
          "#ef4444",
          "#22c55e"
        ];

  const hasData =
    revenue > 0 ||
    cost > 0;

  /* =====================================
     UI
  ===================================== */

  return (
    <div className="card glow">

      <div className="flex items-center justify-between gap-4 mb-4">

        <div>
          <h3 className="font-bold text-lg">
            Revenue Split
          </h3>

          <p className="text-sm text-slate-400 mt-1">
            Revenue:

            <span className="ml-1 font-semibold text-white">
              {money(
                revenue
              )}
            </span>
          </p>
        </div>

        <div className="badge flex items-center gap-2 px-3 py-2 rounded-2xl border border-white/10 bg-white/5">
          <TrendingUp size={14} />
          <span className="text-sm">
            Analysis
          </span>
        </div>

      </div>

      {/* SUMMARY */}

      <div className="grid sm:grid-cols-2 gap-4 mb-4">

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center gap-2 text-slate-400 text-sm">
            <Wallet size={14} />
            Purchases
          </div>

          <h3 className="text-xl font-bold mt-2">
            {money(cost)}
          </h3>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center gap-2 text-slate-400 text-sm">
            {isLoss ? (
              <AlertTriangle size={14} />
            ) : (
              <TrendingUp size={14} />
            )}

            {isLoss
              ? "Loss"
              : "Profit"}
          </div>

          <h3
            className={`text-xl font-bold mt-2 ${
              isLoss
                ? "text-red-400"
                : "text-emerald-400"
            }`}
          >
            {money(
              Math.abs(
                profit
              )
            )}
          </h3>
        </div>

      </div>

      {/* CHART */}

      {!hasData ? (
        <div className="h-[340px] flex items-center justify-center text-slate-400">
          No financial data available
        </div>
      ) : (
        <div className="w-full h-[340px]">

          <ResponsiveContainer
            width="100%"
            height="100%"
          >
            <PieChart>

              <Pie
                data={chartData}
                dataKey="value"
                innerRadius={70}
                outerRadius={115}
                paddingAngle={4}
                labelLine={false}
              >
                {chartData.map(
                  (
                    item,
                    i
                  ) => (
                    <Cell
                      key={i}
                      fill={
                        COLORS[i]
                      }
                    />
                  )
                )}
              </Pie>

              <Tooltip
                formatter={(v) => [
                  money(v),
                  "Amount"
                ]}
              />

              <Legend />

            </PieChart>
          </ResponsiveContainer>

        </div>
      )}

    </div>
  );
}