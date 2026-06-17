import {
  useMemo
} from "react";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from "recharts";

import {
  TrendingUp
} from "lucide-react";

function num(v) {
  return Number(v) || 0;
}

function money(v) {
  return `${num(v).toLocaleString()} EGP`;
}

function keyDate(d) {
  return d.toISOString().slice(0, 10);
}

export default function SalesChart({
  sales = []
}) {
  const data =
    useMemo(() => {
      const map = {};

      for (let i = 6; i >= 0; i--) {
        const d =
          new Date();

        d.setDate(
          d.getDate() - i
        );

        map[
          keyDate(d)
        ] = {
          raw:
            keyDate(d),
          date:
            d.toLocaleDateString(
              "en-GB",
              {
                day: "2-digit",
                month:
                  "short"
              }
            ),
          total: 0
        };
      }

      sales.forEach(
        (item) => {
          const d =
            new Date(
              item.created_at ||
              Date.now()
            );

          const key =
            keyDate(d);

          if (map[key]) {
            map[key].total +=
              num(
                item.total
              );
          }
        }
      );

      return Object.values(
        map
      );
    }, [sales]);

  const total =
    useMemo(
      () =>
        data.reduce(
          (
            s,
            x
          ) =>
            s +
            x.total,
          0
        ),
      [data]
    );

  const highest =
    useMemo(
      () =>
        data.length
          ? Math.max(
              ...data.map(
                (x) =>
                  x.total
              )
            )
          : 0,
      [data]
    );

  const hasData =
    total > 0;

  function CustomTooltip({
    active,
    payload,
    label
  }) {
    if (
      active &&
      payload?.length
    ) {
      return (
        <div className="rounded-2xl border border-white/10 bg-slate-950/95 px-4 py-3 shadow-2xl">

          <div className="text-xs text-slate-400 mb-1">
            {label}
          </div>

          <strong className="text-sm text-white">
            {money(
              payload[0]
                .value
            )}
          </strong>

        </div>
      );
    }

    return null;
  }

  return (
    <div className="card glow">

      <div className="flex items-center justify-between gap-4 flex-wrap mb-5">

        <div>
          <h3 className="font-bold text-lg">
            Last 7 Days Sales
          </h3>

          <p className="text-sm text-slate-400 mt-1">

            Total:

            <span className="ml-1 font-semibold text-white">
              {money(
                total
              )}
            </span>

            <span className="mx-2">
              •
            </span>

            Peak:

            <span className="ml-1 font-semibold text-white">
              {money(
                highest
              )}
            </span>

          </p>
        </div>

        <div className="badge flex items-center gap-2 px-3 py-2 rounded-2xl bg-blue-600 text-white">
          <TrendingUp size={14} />
          Revenue Trend
        </div>

      </div>

      {!hasData ? (
        <div className="h-[340px] flex items-center justify-center text-slate-400">
          No sales data available
        </div>
      ) : (
        <div className="w-full h-[340px]">

          <ResponsiveContainer
            width="100%"
            height="100%"
          >
            <AreaChart
              data={data}
              margin={{
                top: 10,
                right: 10,
                left: -20,
                bottom: 0
              }}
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
                    offset="0%"
                    stopColor="#3b82f6"
                    stopOpacity={0.45}
                  />

                  <stop
                    offset="100%"
                    stopColor="#3b82f6"
                    stopOpacity={0}
                  />
                </linearGradient>
              </defs>

              <CartesianGrid
                stroke="rgba(255,255,255,.08)"
                strokeDasharray="3 3"
              />

              <XAxis
                dataKey="date"
                tick={{
                  fill:
                    "#94a3b8",
                  fontSize: 12
                }}
                axisLine={false}
                tickLine={false}
              />

              <YAxis
                tickFormatter={(v) =>
                  v >= 1000
                    ? `${Math.round(v / 1000)}k`
                    : v
                }
                tick={{
                  fill:
                    "#94a3b8",
                  fontSize: 12
                }}
                axisLine={false}
                tickLine={false}
              />

              <Tooltip
                content={
                  <CustomTooltip />
                }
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
                dot={{
                  r: 4,
                  fill:
                    "#3b82f6"
                }}
                activeDot={{
                  r: 6
                }}
              />

            </AreaChart>
          </ResponsiveContainer>

        </div>
      )}

    </div>
  );
}