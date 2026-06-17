import {
  useMemo
} from "react";

import {
  ResponsiveContainer,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Area,
  AreaChart
} from "recharts";

import {
  TrendingUp
} from "lucide-react";

/* =====================================
   HELPERS
===================================== */

function num(v) {
  return Number(v) || 0;
}

/* =====================================
   COMPONENT
===================================== */

export default function MonthlyLineChart({
  sales = []
}) {
  const currentYear =
    new Date().getFullYear();

  const months = [
    "Jan","Feb","Mar","Apr",
    "May","Jun","Jul","Aug",
    "Sep","Oct","Nov","Dec"
  ];

  /* =====================================
     DATA
  ===================================== */

  const data =
    useMemo(() => {
      const totals =
        Array(12).fill(0);

      for (const item of sales) {
        const d =
          new Date(
            item.created_at ||
            Date.now()
          );

        if (
          d.getFullYear() ===
          currentYear
        ) {
          totals[
            d.getMonth()
          ] += num(
            item.total
          );
        }
      }

      return months.map(
        (month, i) => ({
          month,
          total:
            totals[i]
        })
      );
    }, [
      sales,
      currentYear
    ]);

  const grandTotal =
    useMemo(
      () =>
        data.reduce(
          (
            sum,
            x
          ) =>
            sum +
            x.total,
          0
        ),
      [data]
    );

  const hasData =
    grandTotal > 0;

  /* =====================================
     UI
  ===================================== */

  return (
    <div className="card glow">

      <div className="flex items-center justify-between gap-4 mb-4">

        <div>
          <h3 className="font-bold text-lg">
            Monthly Sales
          </h3>

          <p className="text-sm text-slate-400 mt-1">
            {currentYear}

            <span className="mx-2">
              •
            </span>

            Total:

            <span className="ml-1 font-semibold text-white">
              {grandTotal.toLocaleString()} EGP
            </span>
          </p>
        </div>

        <div className="badge flex items-center gap-2 px-3 py-2 rounded-2xl border border-white/10 bg-white/5">
          <TrendingUp size={14} />
          <span className="text-sm">
            Trend
          </span>
        </div>

      </div>

      {!hasData ? (
        <div className="h-[340px] flex items-center justify-center text-slate-400">
          No sales data available
        </div>
      ) : (
        <div className="w-full h-[340px] min-h-[340px]">

          <ResponsiveContainer
            width="100%"
            height="100%"
          >
            <AreaChart
              data={data}
            >
              <defs>
                <linearGradient
                  id="salesFill"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="5%"
                    stopColor="#3b82f6"
                    stopOpacity={0.35}
                  />

                  <stop
                    offset="95%"
                    stopColor="#3b82f6"
                    stopOpacity={0}
                  />
                </linearGradient>
              </defs>

              <CartesianGrid
                strokeDasharray="3 3"
                opacity={0.2}
              />

              <XAxis
                dataKey="month"
              />

              <YAxis
                tickFormatter={(v) =>
                  v >= 1000
                    ? `${Math.round(v / 1000)}k`
                    : v
                }
              />

              <Tooltip
                formatter={(v) => [
                  `${num(v).toLocaleString()} EGP`,
                  "Sales"
                ]}
              />

              <Area
                type="monotone"
                dataKey="total"
                stroke="#3b82f6"
                strokeWidth={3}
                fill="url(#salesFill)"
              />

              <Line
                type="monotone"
                dataKey="total"
                stroke="#2563eb"
                strokeWidth={2}
                dot={{ r: 4 }}
              />

            </AreaChart>
          </ResponsiveContainer>

        </div>
      )}

    </div>
  );
}